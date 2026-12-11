package com.insurewise.ocr;

import net.sourceforge.tess4j.ITessAPI;
import net.sourceforge.tess4j.Tesseract;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Gets text out of a policy copy:
 *  - text PDFs: PDFBox text layer (fast, exact)
 *  - scanned PDFs: each page rendered at 300 DPI, then Tesseract OCR
 *  - photos (JPG/PNG/...): grayscale + upscale, then Tesseract OCR
 * Tesseract runs in-process through Tess4J. Its Windows x64 DLLs ship inside the tess4j jar;
 * on Linux/macOS install the tesseract package. Language data (eng.traineddata) is bundled in backend/tessdata.
 */
@Service
public class TextExtractor {
    private static final Logger log = LoggerFactory.getLogger(TextExtractor.class);

    public enum Method { PDF_TEXT, OCR_PDF, OCR_IMAGE, PLAIN_TEXT }

    public record Result(String text, Method method, int pages, List<String> warnings) {}

    /**
     * PDF text layer and/or page images, without running Tesseract.
     * Used so Gemini can read the document; Tesseract is only used as a fallback.
     */
    public record Prepared(String text, boolean pdf, boolean textSufficient, int pages,
                           List<String> warnings, List<byte[]> jpegs) {}

    private final String tessdata;
    private final String language;
    private final int maxPages;

    public TextExtractor(@Value("${app.ocr.tessdata}") String tessdata, @Value("${app.ocr.language}") String language,
                         @Value("${app.ocr.max-pages}") int maxPages) {
        this.tessdata = resolveTessdata(tessdata);
        this.language = language;
        this.maxPages = maxPages;
        log.info("OCR tessdata: {} (eng.traineddata present: {})", this.tessdata, Files.exists(Path.of(this.tessdata, language + ".traineddata")));
    }

    static String resolveTessdata(String configured) {
        List<Path> candidates = new ArrayList<>();
        candidates.add(Path.of(configured));
        candidates.add(Path.of("backend", "tessdata"));
        String env = System.getenv("TESSDATA_PREFIX");
        if (env != null) { candidates.add(Path.of(env)); candidates.add(Path.of(env, "tessdata")); }
        candidates.add(Path.of("/usr/share/tesseract-ocr/5/tessdata"));
        candidates.add(Path.of("C:/Program Files/Tesseract-OCR/tessdata"));
        for (Path p : candidates) if (Files.exists(p.resolve("eng.traineddata"))) return p.toAbsolutePath().toString();
        return Path.of(configured).toAbsolutePath().toString();
    }


    static final int GEMINI_DPI = 180;
    static final int GEMINI_MAX_EDGE = 2000;
    static final int TEXT_MIN_CHARS = 80;

    public Prepared prepare(byte[] bytes, String fileName, String contentType) throws IOException {
        String name = fileName == null ? "" : fileName.toLowerCase(Locale.ROOT);
        String ct = contentType == null ? "" : contentType.toLowerCase(Locale.ROOT);
        List<String> warnings = new ArrayList<>();
        boolean isPdf = name.endsWith(".pdf") || ct.contains("pdf") || (bytes.length > 4 && new String(bytes, 0, 4, StandardCharsets.ISO_8859_1).equals("%PDF"));
        if (isPdf) {
            try (PDDocument doc = Loader.loadPDF(bytes)) {
                int total = doc.getNumberOfPages();
                int pages = Math.min(total, maxPages);
                if (total > maxPages) warnings.add("Only the first " + maxPages + " pages were read.");
                PDFTextStripper stripper = new PDFTextStripper();
                stripper.setSortByPosition(true);
                if (total > 0) {
                    stripper.setStartPage(1);
                    stripper.setEndPage(pages);
                }
                String text = stripper.getText(doc);
                boolean enough = text.replaceAll("\\s", "").length() >= TEXT_MIN_CHARS;
                List<byte[]> jpegs = new ArrayList<>();
                if (!enough) {
                    PDFRenderer renderer = new PDFRenderer(doc);
                    for (int i = 0; i < pages; i++) {
                        BufferedImage img = renderer.renderImageWithDPI(i, GEMINI_DPI, ImageType.RGB);
                        jpegs.add(toJpeg(img, GEMINI_MAX_EDGE));
                    }
                }
                return new Prepared(text, true, enough, enough ? total : pages, warnings, jpegs);
            }
        }
        BufferedImage img = null;
        try { img = ImageIO.read(new ByteArrayInputStream(bytes)); } catch (Exception ignored) {}
        if (img != null) {
            return new Prepared("", false, false, 1, warnings, List.of(toJpeg(img, GEMINI_MAX_EDGE)));
        }
        String text = new String(bytes, StandardCharsets.UTF_8);
        if (text.chars().filter(c -> c < 9 || (c > 13 && c < 32)).count() > text.length() / 20)
            throw new IllegalArgumentException("Unsupported file. Upload a PDF, JPG or PNG of the policy.");
        return new Prepared(text, false, text.replaceAll("\\s", "").length() >= TEXT_MIN_CHARS, 1, warnings, List.of());
    }

    /** Encode a page or photo as a reasonably sized JPEG for the vision model. */
    static byte[] toJpeg(BufferedImage src, int maxEdge) throws IOException {
        int w = src.getWidth(), h = src.getHeight();
        double scale = 1.0;
        int longest = Math.max(w, h);
        if (longest > maxEdge) scale = maxEdge / (double) longest;
        int nw = Math.max(1, (int) Math.round(w * scale)), nh = Math.max(1, (int) Math.round(h * scale));
        BufferedImage out = new BufferedImage(nw, nh, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, nw, nh);
        g.drawImage(src, 0, 0, nw, nh, null);
        g.dispose();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ImageWriteParam param = writer.getDefaultWriteParam();
        if (param.canWriteCompressed()) {
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(0.82f);
        }
        ImageOutputStream ios = ImageIO.createImageOutputStream(baos);
        if (ios == null) {
            writer.dispose();
            if (!ImageIO.write(out, "jpg", baos)) throw new IOException("No JPEG writer available");
            return baos.toByteArray();
        }
        try {
            writer.setOutput(ios);
            writer.write(null, new IIOImage(out, null, null), param);
        } finally {
            ios.close();
            writer.dispose();
        }
        return baos.toByteArray();
    }

    public Result extract(byte[] bytes, String fileName, String contentType) throws IOException {
        String name = fileName == null ? "" : fileName.toLowerCase(Locale.ROOT);
        String ct = contentType == null ? "" : contentType.toLowerCase(Locale.ROOT);
        List<String> warnings = new ArrayList<>();
        boolean isPdf = name.endsWith(".pdf") || ct.contains("pdf") || (bytes.length > 4 && new String(bytes, 0, 4, StandardCharsets.ISO_8859_1).equals("%PDF"));
        if (isPdf) {
            try (PDDocument doc = Loader.loadPDF(bytes)) {
                PDFTextStripper stripper = new PDFTextStripper();
                stripper.setSortByPosition(true);
                String text = stripper.getText(doc);
                if (text.replaceAll("\\s", "").length() >= 80) return new Result(text, Method.PDF_TEXT, doc.getNumberOfPages(), warnings);
                // scanned PDF -> OCR each page
                PDFRenderer renderer = new PDFRenderer(doc);
                StringBuilder sb = new StringBuilder();
                int pages = Math.min(doc.getNumberOfPages(), maxPages);
                if (doc.getNumberOfPages() > maxPages) warnings.add("Only the first " + maxPages + " pages were read.");
                for (int i = 0; i < pages; i++) {
                    BufferedImage img = renderer.renderImageWithDPI(i, 300, ImageType.GRAY);
                    sb.append(ocr(img)).append("\n");
                }
                return new Result(sb.toString(), Method.OCR_PDF, pages, warnings);
            }
        }
        BufferedImage img = null;
        try { img = ImageIO.read(new ByteArrayInputStream(bytes)); } catch (Exception ignored) {}
        if (img != null) return new Result(ocr(prepare(img)), Method.OCR_IMAGE, 1, warnings);
        String text = new String(bytes, StandardCharsets.UTF_8);
        if (text.chars().filter(c -> c < 9 || (c > 13 && c < 32)).count() > text.length() / 20)
            throw new IllegalArgumentException("Unsupported file. Upload a PDF, JPG or PNG of the policy.");
        return new Result(text, Method.PLAIN_TEXT, 1, warnings);
    }

    /** Grayscale and upscale small photos so Tesseract sees ~300 DPI text. */
    static BufferedImage prepare(BufferedImage src) {
        double scale = src.getWidth() < 1800 ? Math.min(3.0, 2000.0 / src.getWidth()) : 1.0;
        int w = (int) Math.round(src.getWidth() * scale), h = (int) Math.round(src.getHeight() * scale);
        BufferedImage out = new BufferedImage(w, h, BufferedImage.TYPE_BYTE_GRAY);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, w, h);
        g.drawImage(src, 0, 0, w, h, null);
        g.dispose();
        return out;
    }

    String ocr(BufferedImage img) {
        try {
            Tesseract t = new Tesseract();
            t.setDatapath(tessdata);
            t.setLanguage(language);
            t.setPageSegMode(ITessAPI.TessPageSegMode.PSM_AUTO);
            t.setVariable("user_defined_dpi", "300");
            t.setVariable("preserve_interword_spaces", "1");
            return t.doOCR(img);
        } catch (Throwable e) {
            log.warn("OCR failed", e);
            throw new IllegalStateException("OCR engine unavailable: " + e.getMessage()
                    + ". On Windows this works out of the box; on Linux install the 'tesseract-ocr' package.");
        }
    }

    public boolean ocrAvailable() {
        try {
            BufferedImage img = new BufferedImage(200, 60, BufferedImage.TYPE_BYTE_GRAY);
            Graphics2D g = img.createGraphics();
            g.setColor(Color.WHITE); g.fillRect(0, 0, 200, 60); g.setColor(Color.BLACK);
            g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 32)); g.drawString("TEST 123", 10, 42); g.dispose();
            return ocr(img).toUpperCase(Locale.ROOT).contains("TEST");
        } catch (Throwable e) {
            return false;
        }
    }
}
