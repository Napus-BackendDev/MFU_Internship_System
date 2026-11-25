# Formal Thai proposal builder (python-docx) matching the DTI proposal layout:
# A4, margins L3/R2/T2.5/B2 cm, TH Sarabun New 16 pt, H1 19 pt, H2 17 pt, gray table headers.
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

FONT = 'TH Sarabun New'
import re as _re
from docx.enum.text import WD_COLOR_INDEX


def add_text(p, text, size=16, bold=False):
    # [placeholder] segments are highlighted yellow so the author can fill them in
    # only [ไทย ...] or [3,000]-style brackets are placeholders; API paths like [/{id}] are not
    for part in _re.split(r'(\[(?:[^\]]*[฀-๿][^\]]*|[\d,]+)\])', text):
        if not part:
            continue
        r = p.add_run(part)
        r._cs_text = bool(_re.search('[฀-๿]', part))
        _font(r, size, bold)
        if _re.fullmatch(r'\[(?:[^\]]*[฀-๿][^\]]*|[\d,]+)\]', part):
            r.font.highlight_color = WD_COLOR_INDEX.YELLOW


def _font(run_or_style, size=None, bold=None):
    f = run_or_style.font
    f.name = FONT
    if size:
        f.size = Pt(size)
    if bold is not None:
        f.bold = bold
    rpr = run_or_style.element.get_or_add_rPr()
    rfonts = rpr.find(qn('w:rFonts'))
    if rfonts is None:
        rfonts = OxmlElement('w:rFonts')
        rpr.append(rfonts)
    for k in ('w:ascii', 'w:hAnsi', 'w:eastAsia', 'w:cs'):
        rfonts.set(qn(k), FONT)
    if size:
        szcs = rpr.find(qn('w:szCs'))
        if szcs is None:
            szcs = OxmlElement('w:szCs')
            rpr.append(szcs)
        szcs.set(qn('w:val'), str(int(size * 2)))
    lang = rpr.find(qn('w:lang'))
    if lang is None:
        lang = OxmlElement('w:lang'); rpr.append(lang)
    lang.set(qn('w:val'), 'en-US'); lang.set(qn('w:bidi'), 'th-TH')
    if getattr(run_or_style, '_cs_text', False) and rpr.find(qn('w:cs')) is None:
        rpr.append(OxmlElement('w:cs'))
    if bold:
        if rpr.find(qn('w:bCs')) is None:
            rpr.append(OxmlElement('w:bCs'))


def _field(paragraph, instr, placeholder=''):
    r = paragraph.add_run()
    fc = OxmlElement('w:fldChar'); fc.set(qn('w:fldCharType'), 'begin'); r._r.append(fc)
    it = OxmlElement('w:instrText'); it.set(qn('xml:space'), 'preserve'); it.text = instr; r._r.append(it)
    fc2 = OxmlElement('w:fldChar'); fc2.set(qn('w:fldCharType'), 'separate'); r._r.append(fc2)
    t = OxmlElement('w:t'); t.text = placeholder; r._r.append(t)
    fc3 = OxmlElement('w:fldChar'); fc3.set(qn('w:fldCharType'), 'end'); r._r.append(fc3)
    _font(r, 16)
    return r


def _shade(cell, fill):
    tcpr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement('w:shd'); sh.set(qn('w:val'), 'clear'); sh.set(qn('w:color'), 'auto'); sh.set(qn('w:fill'), fill)
    tcpr.append(sh)


def _repeat_header(row):
    trpr = row._tr.get_or_add_trPr()
    h = OxmlElement('w:tblHeader'); h.set(qn('w:val'), 'true'); trpr.append(h)


def _cant_split(row):
    trpr = row._tr.get_or_add_trPr()
    c = OxmlElement('w:cantSplit'); c.set(qn('w:val'), 'true'); trpr.append(c)


class Proposal:
    def __init__(self):
        self.d = Document()
        s = self.d.sections[0]
        s.page_width, s.page_height = Cm(21), Cm(29.7)
        s.left_margin, s.right_margin, s.top_margin, s.bottom_margin = Cm(3), Cm(2), Cm(2.5), Cm(2)
        st = self.d.styles
        _font(st['Normal'], 16)
        st['Normal'].paragraph_format.space_after = Pt(0)
        st['Normal'].paragraph_format.line_spacing = 1.0
        for name, size in (('Heading 1', 19), ('Heading 2', 17), ('Title', 28)):
            _font(st[name], size, True)
            st[name].font.color.rgb = RGBColor(0, 0, 0)
            st[name].font.italic = False
        st['Heading 1'].paragraph_format.space_before = Pt(12)
        st['Heading 1'].paragraph_format.space_after = Pt(6)
        st['Heading 2'].paragraph_format.space_before = Pt(8)
        st['Heading 2'].paragraph_format.space_after = Pt(4)
        _font(st['List Paragraph'], 16)
        self.tables = 0
        self.figures = 0
        self.first_body = True

    # ---------- page furniture ----------
    def logo(self, path, height_cm, before_pt=0):
        p = self.d.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(before_pt)
        p.add_run().add_picture(path, height=Cm(height_cm))

    def cover(self, lines):
        """lines: list of (text, size, bold, space_before_pt)."""
        for text, size, bold, before in lines:
            p = self.d.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = Pt(before)
            add_text(p, text, size, bold)

    def toc(self, title='สารบัญ'):
        self.body_section()
        p = self.d.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(title); _font(r, 19, True)
        p = self.d.add_paragraph()
        _field(p, 'TOC \\o "1-1" \\h \\z \\u', 'คลิกขวาแล้วเลือกอัปเดตเขตข้อมูลเพื่อสร้างสารบัญ')
        self.page_break()

    def body_section(self):
        """New section whose header shows the page number (cover has none)."""
        sec = self.d.add_section(WD_SECTION.NEW_PAGE)
        sec.header.is_linked_to_previous = False
        hp = sec.header.paragraphs[0]; hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        _field(hp, 'PAGE', '1')
        pg = sec._sectPr.find(qn('w:pgNumType'))
        if pg is None:
            pg = OxmlElement('w:pgNumType'); sec._sectPr.append(pg)
        pg.set(qn('w:start'), '1')
        self.d.sections[0].header.is_linked_to_previous = False

    def page_break(self):
        self.d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

    # ---------- text ----------
    def h1(self, text, new_page=False):
        if new_page:
            self.page_break()
        p = self.d.add_heading(text, level=1)
        for r in p.runs: _font(r, 19, True); r.font.color.rgb = RGBColor(0, 0, 0)
        p.paragraph_format.keep_with_next = True
        return p

    def h2(self, text):
        p = self.d.add_heading(text, level=2)
        for r in p.runs: _font(r, 17, True); r.font.color.rgb = RGBColor(0, 0, 0)
        p.paragraph_format.keep_with_next = True
        return p

    def para(self, text, indent=True, bold_prefix=None, align=WD_ALIGN_PARAGRAPH.LEFT):
        p = self.d.add_paragraph()
        p.alignment = align
        if indent:
            p.paragraph_format.first_line_indent = Cm(1.25)
        if bold_prefix:
            r = p.add_run(bold_prefix); _font(r, 16, True)
        add_text(p, text)
        return p

    def note(self, text):
        p = self.d.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        r = p.add_run(text); _font(r, 14); r.italic = True
        return p

    def numbered(self, items, start_indent=1.25):
        for i, it in enumerate(items, 1):
            p = self.d.add_paragraph(style='List Paragraph')
            p.paragraph_format.left_indent = Cm(start_indent + 0.6)
            p.paragraph_format.first_line_indent = Cm(-0.6)
            add_text(p, f'{i}. {it}')

    def bullets(self, items, start_indent=1.25):
        for it in items:
            p = self.d.add_paragraph(style='List Paragraph')
            p.paragraph_format.left_indent = Cm(start_indent + 0.5)
            p.paragraph_format.first_line_indent = Cm(-0.5)
            add_text(p, '• ' + it)

    # ---------- tables & figures ----------
    def table(self, caption, headers, rows, widths_cm, size=14, center_cols=()):
        self.tables += 1
        cp = self.d.add_paragraph(); cp.paragraph_format.keep_with_next = True
        cp.paragraph_format.space_before = Pt(6)
        r = cp.add_run(f'ตารางที่ {self.tables} '); _font(r, 16, True)
        r = cp.add_run(caption); _font(r, 16)
        t = self.d.add_table(rows=1, cols=len(headers))
        t.style = 'Table Grid'
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        t.autofit = False
        for i, h in enumerate(headers):
            c = t.rows[0].cells[i]; c.width = Cm(widths_cm[i]); _shade(c, 'E7E6E6')
            c.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
            c.paragraphs[0].paragraph_format.keep_with_next = True
            rr = c.paragraphs[0].add_run(h); _font(rr, size, True)
        _repeat_header(t.rows[0])
        for row in rows:
            cells = t.add_row().cells
            _cant_split(t.rows[-1])
            for i, v in enumerate(row):
                c = cells[i]; c.width = Cm(widths_cm[i])
                parts = str(v).split('\n')
                for j, part in enumerate(parts):
                    para = c.paragraphs[0] if j == 0 else c.add_paragraph()
                    if i in center_cols:
                        para.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    add_text(para, part, size)
        self.d.add_paragraph()
        return t

    def figure(self, path, caption, width_cm=16):
        self.figures += 1
        p = self.d.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.keep_with_next = True
        p.add_run().add_picture(path, width=Cm(width_cm))
        cp = self.d.add_paragraph(); cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = cp.add_run(f'ภาพที่ {self.figures} '); _font(r, 16, True)
        r = cp.add_run(caption); _font(r, 16)
        cp.paragraph_format.space_after = Pt(6)

    def signature(self, name, role):
        for text, before in (('ลงชื่อ ................................................ ผู้จัดทำ', 36), (f'({name})', 4), (role, 0)):
            p = self.d.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = Pt(before)
            p.paragraph_format.left_indent = Cm(6)
            add_text(p, text)

    def save(self, path):
        self.d.save(path)
