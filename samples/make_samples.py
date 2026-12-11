"""Generates the sample policy copies used to test OCR (python3 make_samples.py). Needs reportlab, Pillow, pdftoppm."""
import random, subprocess, os
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table, TableStyle, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from PIL import Image, ImageFilter, ImageEnhance

ss = getSampleStyleSheet()
H = ParagraphStyle('h', parent=ss['Title'], fontSize=16, spaceAfter=2)
S = ParagraphStyle('s', parent=ss['Normal'], fontSize=8.5, textColor=colors.HexColor('#555555'))
B = ParagraphStyle('b', parent=ss['Normal'], fontSize=9.5, leading=12)

def kv(rows, col=(52*mm, 120*mm)):
    t = Table([[Paragraph('<b>%s</b>' % k, B), Paragraph(v, B)] for k, v in rows], colWidths=col)
    t.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#BBBBBB')), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                           ('BACKGROUND', (0, 0), (0, -1), colors.HexColor('#F2F4F8'))]))
    return t

def grid(head, rows, widths):
    t = Table([head] + rows, colWidths=widths)
    t.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#BBBBBB')), ('FONTSIZE', (0, 0), (-1, -1), 9),
                           ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1F3B73')), ('TEXTCOLOR', (0, 0), (-1, 0), colors.white)]))
    return t

def build(name, story):
    SimpleDocTemplate(name, pagesize=A4, leftMargin=18*mm, rightMargin=18*mm, topMargin=14*mm, bottomMargin=14*mm).build(story)

# 1) Care Health – renewal copy of an existing client's policy (matches CS-1029384756, with changes)
build('care-supreme-renewal.pdf', [
    Paragraph('Care Health Insurance Limited', H),
    Paragraph('(Formerly known as Religare Health Insurance Company Limited) &nbsp; IRDAI Reg. No. 148', S),
    Spacer(1, 4*mm), Paragraph('<b>POLICY SCHEDULE – CARE SUPREME (Family Floater)</b>', B), Spacer(1, 3*mm),
    kv([('Policy Number', 'CS-1029384756'), ('Plan Name', 'Care Supreme'), ('Proposer Name', 'Mr. Chandrakant Tadoba Bamane'),
        ('Date of Birth', '14/03/1968'), ('Mobile No.', '+91 99204 56789'), ('Email ID', 'c.bamane1968@gmail.com'),
        ('Address', 'Flat 1202, Lodha Aqua, Mahavir Nagar, Kandivali West, Mumbai 400067'),
        ('Policy Period', 'From 29/11/2026 00:00 hrs To 28/11/2027 Midnight'), ('Sum Insured', 'Rs. 10,00,000'),
        ('Cover Type', 'Family Floater'), ('Total Premium (incl. GST)', 'Rs. 21,240.00')]),
    Spacer(1, 4*mm), Paragraph('<b>Details of Insured Persons</b>', B), Spacer(1, 2*mm),
    grid(['Sr.', 'Name of Insured', 'Relationship', 'DOB', 'Age'],
         [['1', 'Chandrakant Tadoba Bamane', 'Self', '14/03/1968', '58'], ['2', 'Sunita Chandrakant Bamane', 'Spouse', '05/07/1971', '55'],
          ['3', 'Rohan Bamane', 'Son', '19/12/2001', '24']], [12*mm, 70*mm, 30*mm, 30*mm, 20*mm]),
    Spacer(1, 6*mm),
    Paragraph('Intermediary / Agent Name: Manav Thakkar &nbsp; Agent Code: 20045671 &nbsp; Agent Mobile: 9920456789', S),
    Paragraph('Customer Care: 1800-102-4488 &nbsp; Email: customerfirst@careinsurance.com', S),
    Paragraph('Registered Office: 5th Floor, 19 Chawla House, Nehru Place, New Delhi 110019', S)])

# 2) HDFC ERGO – a brand-new client
build('hdfc-optima-secure-new-client.pdf', [
    Paragraph('HDFC ERGO General Insurance Company Limited', H),
    Paragraph('IRDAI Reg. No. 146 &nbsp; CIN: U66030MH2007PLC177117', S), Spacer(1, 4*mm),
    Paragraph('<b>my:Optima Secure – Policy Schedule cum Certificate of Insurance</b>', B), Spacer(1, 3*mm),
    kv([('Name of the Insured', 'Ms. Ananya Rajesh Mehta'), ('Policy No.', '2856 2045 1187 6600 000'),
        ('Product Name', 'my:Optima Secure'), ('Period of Insurance', '15-Jan-2027 to 14-Jan-2028'),
        ('Insured DOB', '22-Aug-1991'), ('Contact Number', '98330 77121'), ('E-mail', 'ananya.mehta91@gmail.com'),
        ('Communication Address', '3rd Floor, Sai Krupa CHS, Gokhale Road, Naupada, Thane West 400602'),
        ('Basic Sum Insured', 'INR 15,00,000'), ('Plan Type', 'Individual')]),
    Spacer(1, 4*mm), Paragraph('<b>Premium Details</b>', B),
    kv([('Net Premium', 'INR 18,940.00'), ('GST @ 18%', 'INR 3,409.20'), ('Total Premium', 'INR 22,349.20')]),
    Spacer(1, 6*mm), Paragraph('For claims call 022 6234 6234 &nbsp; Registered & Corporate Office: 1st Floor, HDFC House, 165-166 Backbay Reclamation, Churchgate, Mumbai 400020', S)])

# 3) Tata AIG motor
build('tata-aig-motor.pdf', [
    Paragraph('TATA AIG General Insurance Company Limited', H),
    Paragraph('Auto Secure – Private Car Package Policy', S), Spacer(1, 4*mm),
    Paragraph('<b>CERTIFICATE OF INSURANCE CUM POLICY SCHEDULE</b>', B), Spacer(1, 3*mm),
    kv([('Policy No', '6201/58823410/00/000'), ('Insured Name', 'Mr. Farhan Iqbal Shaikh'), ('Mobile', '9892233445'),
        ('Address', '204, Al-Noor Apartments, SV Road, Jogeshwari West, Mumbai 400102'),
        ('Period of Insurance', 'From 12/12/2026 To 11/12/2027'), ('Vehicle', 'Hyundai Creta SX 1.5 Petrol, MH-02-FG-4471'),
        ('Insured Declared Value (IDV)', 'Rs. 9,85,000'), ('Total Premium Payable', 'Rs. 14,632')]),
    Spacer(1, 6*mm), Paragraph('Toll free: 1800 266 7780 &nbsp; Registered Office: Peninsula Business Park, Tower A, 15th Floor, Lower Parel, Mumbai 400013', S)])

# 4) Scanned versions of the HDFC copy: a skewed noisy photo (JPG) and an image-only PDF
subprocess.run(['pdftoppm', '-r', '200', '-png', '-singlefile', 'hdfc-optima-secure-new-client.pdf', '_page'], check=True)
img = Image.open('_page.png').convert('L')
img = img.rotate(1.6, expand=True, fillcolor=245)
random.seed(7)
px = img.load()
w, h = img.size
for _ in range(w * h // 60):
    x, y = random.randrange(w), random.randrange(h)
    px[x, y] = random.choice((80, 200, 230))
img = img.filter(ImageFilter.GaussianBlur(0.6))
img = ImageEnhance.Contrast(img).enhance(0.85)
img.save('hdfc-optima-secure-scan.jpg', quality=72)
img.convert('RGB').save('hdfc-optima-secure-scan.pdf', resolution=200)
os.remove('_page.png')
print('done')
