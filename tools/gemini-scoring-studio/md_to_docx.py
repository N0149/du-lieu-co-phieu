#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Chuyển đổi báo cáo Markdown sang file Word (.docx) chuẩn đẹp
để lưu dự phòng đồng bộ vào E:\\My Drive\\Nghiên cứu chuyên sâu AI.
"""

import sys
import os
import re
import docx
from docx.shared import Pt, RGBColor, Inches
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

sys.stdout.reconfigure(encoding="utf-8")


def set_cell_shading(cell, fill_hex):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def set_table_borders(table):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>'
        '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>'
        '</w:tblBorders>'
    )
    tblPr.append(borders)


def add_inline_formatted_runs(paragraph, text, base_size=11, base_color=None):
    """Parse **bold**, *italic*, `code` inline markdown into Word runs."""
    # Clean stray HTML tags like <br>
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    token_pattern = re.compile(r"(\*\*[^*]+?\*\*|`[^`]+?`|\*[^*\n]+?\*)")
    pos = 0
    for m in token_pattern.finditer(text):
        if m.start() > pos:
            r = paragraph.add_run(text[pos : m.start()])
            r.font.name = "Calibri"
            r.font.size = Pt(base_size)
            if base_color:
                r.font.color.rgb = base_color
        tok = m.group(0)
        if tok.startswith("**") and tok.endswith("**"):
            r = paragraph.add_run(tok[2:-2])
            r.bold = True
            r.font.name = "Calibri"
            r.font.size = Pt(base_size)
            if base_color:
                r.font.color.rgb = base_color
        elif tok.startswith("`") and tok.endswith("`"):
            r = paragraph.add_run(tok[1:-1])
            r.font.name = "Consolas"
            r.font.size = Pt(max(9, base_size - 1))
        elif tok.startswith("*") and tok.endswith("*"):
            r = paragraph.add_run(tok[1:-1])
            r.italic = True
            r.font.name = "Calibri"
            r.font.size = Pt(base_size)
            if base_color:
                r.font.color.rgb = base_color
        pos = m.end()

    if pos < len(text):
        r = paragraph.add_run(text[pos:])
        r.font.name = "Calibri"
        r.font.size = Pt(base_size)
        if base_color:
            r.font.color.rgb = base_color


def is_table_separator(line):
    stripped = line.strip()
    if not stripped.startswith("|"):
        return False
    cells = [c.strip() for c in stripped.strip("|").split("|")]
    return len(cells) >= 1 and all(re.match(r"^:?-{2,}:?$", c) for c in cells if c != "")


def split_table_row(line):
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [c.strip() for c in s.split("|")]


def markdown_to_docx(md_text, output_path):
    # Strip YAML frontmatter if present
    md_text = re.sub(r"^---\s*\n[\s\S]*?\n---\s*\n?", "", md_text.strip())
    # Strip HTML comments (e.g., EVENT_LOG_START / EVENT_LOG_END markers)
    md_text = re.sub(r"<!--[\s\S]*?-->", "", md_text)
    # Strip internal scoring-params / scoring-update / python scratch code fences
    md_text = re.sub(
        r"```(?:scoring-params|scoring_params|scoring-update|scoring_update|python|py)[\s\S]*?```",
        "",
        md_text,
        flags=re.IGNORECASE,
    ).strip()

    doc = docx.Document()
    for section in doc.sections:
        section.top_margin = Inches(0.7)
        section.bottom_margin = Inches(0.7)
        section.left_margin = Inches(0.7)
        section.right_margin = Inches(0.7)

    normal_style = doc.styles["Normal"]
    normal_style.font.name = "Calibri"
    normal_style.font.size = Pt(11)

    lines = md_text.splitlines()
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        # Horizontal rule
        if re.match(r"^(-{3,}|\*{3,}|_{3,})$", stripped):
            i += 1
            continue

        # Code block
        if stripped.startswith("```"):
            code_lines = []
            i += 1
            while i < n and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1
            p = doc.add_paragraph()
            r = p.add_run("\n".join(code_lines))
            r.font.name = "Consolas"
            r.font.size = Pt(9.5)
            continue

        # Markdown Table
        if stripped.startswith("|") and i + 1 < n and is_table_separator(lines[i + 1]):
            header_cells = split_table_row(stripped)
            i += 2
            body_rows = []
            while i < n and lines[i].strip().startswith("|"):
                body_rows.append(split_table_row(lines[i]))
                i += 1

            num_cols = max(len(header_cells), *(len(r) for r in body_rows)) if body_rows else len(header_cells)
            if num_cols > 0:
                table = doc.add_table(rows=1 + len(body_rows), cols=num_cols)
                set_table_borders(table)

                # Header row
                hdr_row = table.rows[0]
                for c_idx in range(num_cols):
                    cell = hdr_row.cells[c_idx]
                    set_cell_shading(cell, "1E293B")
                    cell_text = header_cells[c_idx] if c_idx < len(header_cells) else ""
                    p = cell.paragraphs[0]
                    p.paragraph_format.space_before = Pt(2)
                    p.paragraph_format.space_after = Pt(2)
                    clean_hdr = re.sub(r"\*\*", "", cell_text)
                    r = p.add_run(clean_hdr)
                    r.bold = True
                    r.font.name = "Calibri"
                    r.font.size = Pt(9.5)
                    r.font.color.rgb = RGBColor(255, 255, 255)

                # Body rows
                for r_idx, row_data in enumerate(body_rows):
                    row_cells = table.rows[r_idx + 1].cells
                    bg = "F8FAFC" if r_idx % 2 == 1 else "FFFFFF"
                    for c_idx in range(num_cols):
                        cell = row_cells[c_idx]
                        set_cell_shading(cell, bg)
                        val = row_data[c_idx] if c_idx < len(row_data) else ""
                        p = cell.paragraphs[0]
                        p.paragraph_format.space_before = Pt(2)
                        p.paragraph_format.space_after = Pt(2)
                        add_inline_formatted_runs(p, val, base_size=9.5)

                doc.add_paragraph().paragraph_format.space_after = Pt(2)
            continue

        # Headings
        hm = re.match(r"^(#{1,4})\s+(.+)$", stripped)
        if hm:
            level = len(hm.group(1))
            title_text = re.sub(r"\*\*", "", hm.group(2)).strip()
            p = doc.add_heading(level=min(level, 4))
            p.paragraph_format.space_before = Pt(8 if level <= 2 else 5)
            p.paragraph_format.space_after = Pt(3)
            r = p.add_run(title_text)
            r.font.name = "Calibri"
            r.bold = True
            if level == 1:
                r.font.size = Pt(15)
                r.font.color.rgb = RGBColor(15, 23, 42)
            elif level == 2:
                r.font.size = Pt(13)
                r.font.color.rgb = RGBColor(15, 118, 110)
            else:
                r.font.size = Pt(11.5)
                r.font.color.rgb = RGBColor(30, 41, 59)
            i += 1
            continue

        # Bullet list
        bm = re.match(r"^[\-\*\•]\s+(.+)$", stripped)
        if bm:
            p = doc.add_paragraph(style="List Bullet")
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(2)
            add_inline_formatted_runs(p, bm.group(1), base_size=10.5)
            i += 1
            continue

        # Blockquote
        if stripped.startswith(">"):
            quote_text = re.sub(r"^>\s*", "", stripped)
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Inches(0.25)
            p.paragraph_format.space_after = Pt(3)
            add_inline_formatted_runs(p, quote_text, base_size=10.5, base_color=RGBColor(71, 85, 105))
            i += 1
            continue

        # Normal paragraph
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(1)
        p.paragraph_format.space_after = Pt(4)
        add_inline_formatted_runs(p, stripped, base_size=10.5)
        i += 1

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    doc.save(output_path)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python md_to_docx.py <input.md> <output.docx>")
        sys.exit(1)
    in_path = sys.argv[1]
    out_path = sys.argv[2]
    with open(in_path, "r", encoding="utf-8") as f:
        content = f.read()
    markdown_to_docx(content, out_path)
    print(f"OK: {out_path}")
