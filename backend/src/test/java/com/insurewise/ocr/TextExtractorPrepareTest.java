package com.insurewise.ocr;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;

import static org.junit.jupiter.api.Assertions.*;

class TextExtractorPrepareTest {
    @Test
    void textPdfUsesEmbeddedTextAndSkipsImages() throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (PDDocument doc = new PDDocument()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.beginText();
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                cs.newLineAtOffset(50, 700);
                cs.showText("Care Health Insurance Limited Policy Schedule Policy Number CS-1029384756 Proposer Name Ananya Rajesh Mehta Period 15 Jan 2027 to 14 Jan 2028");
                cs.endText();
            }
            doc.save(baos);
        }
        TextExtractor x = new TextExtractor("./tessdata", "eng", 4);
        TextExtractor.Prepared p = x.prepare(baos.toByteArray(), "policy.pdf", "application/pdf");
        assertTrue(p.pdf());
        assertTrue(p.textSufficient(), p.text());
        assertTrue(p.text().contains("CS-1029384756"));
        assertTrue(p.jpegs().isEmpty(), "text PDFs should not be rendered to images");
    }
}
