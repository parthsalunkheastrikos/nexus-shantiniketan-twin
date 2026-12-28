"""Print a .docx as plain text, tables as ' | ' rows. Usage: python -I tools/docx_text.py file.docx"""
import sys
import xml.etree.ElementTree as ET
import zipfile

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def text(node):
    return "".join(t.text or "" for t in node.iter(W + "t"))


def main(path):
    sys.stdout.reconfigure(encoding="utf-8")
    body = ET.fromstring(zipfile.ZipFile(path).read("word/document.xml")).find(W + "body")
    for el in body:
        if el.tag == W + "p" and text(el).strip():
            style = el.find(f"{W}pPr/{W}pStyle")
            head = "## " if style is not None and "eading" in style.get(W + "val", "") else ""
            print(head + text(el))
        elif el.tag == W + "tbl":
            for row in el.iter(W + "tr"):
                print(" | ".join(" / ".join(text(p) for p in c.iter(W + "p")) for c in row.iter(W + "tc")))
            print()


main(sys.argv[1])
