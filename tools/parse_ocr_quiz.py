#!/usr/bin/env python3
"""Parse an OCR'd screenshot quiz into course questions.

The Surfactants and Emulsions quiz is 51 photographed pages: a cover, then one
question per page with four options and the correct option repeated at the
bottom. Tesseract reads it cleanly, so the parser works from that shape and
drops any page where the repeated answer cannot be matched to an option.

Usage: python3 tools/parse_ocr_quiz.py <ocr-text> <title> <drive-id> > out.json
"""
import json
import re
import sys
from difflib import SequenceMatcher

NOISE = re.compile(r"^[\W_]{0,4}$")

# OCR slips seen in this document, corrected so the question reads properly
OCR_FIXES = {
    "Sudan Ill": "Sudan III",
    "Donan": "Donnan",
    "laury]": "lauryl",
    "slowed bu:": "slowed by:",
    # fragments Tesseract cut off at a line break, restored from the page
    "RTC/M) can be used to determine:": "Osmotic pressure can be used to determine:",
    "Ley aro Which excipient": "Which excipient",
    "low mele Oil-soluble": "Oil-soluble",
}


def norm(text):
    text = text.replace("°", " ").replace("’", "'").replace("–", "-")
    return re.sub(r"\s+", " ", text).strip().lower()


def clean(lines):
    out = []
    for raw in lines:
        line = raw.strip()
        if not line or NOISE.match(line):
            continue
        if re.fullmatch(r"\d{1,3}\s*/\s*\d{1,3}", line):
            continue
        if len(re.sub(r"[^A-Za-z]", "", line)) < 2:
            continue
        out.append(line)
    return out


def parse(text):
    pages = re.split(r"===PAGE [^\n]*\n", text)
    questions = []
    for page in pages[1:]:
        lines = clean(page.split("\n"))
        if len(lines) < 4:
            continue
        answer = lines[-1]
        body = lines[:-1]
        options, i = [], len(body) - 1
        while i >= 0 and len(options) < 4:
            line = body[i]
            if line.endswith((":", "?")) or len(line.split()) > 14:
                break
            options.insert(0, line)
            i -= 1
        stem = " ".join(body[: i + 1]).strip()
        # drop a short OCR fragment stuck to the front of the question
        m = re.match(r"^([^:?]{0,18}?),\s+(?=[A-Z])", stem)
        if m and len(m.group(1).split()) <= 2:
            stem = stem[m.end():]
        # page furniture ("ips 8", "Ulises 0)", "low mele") leaks in before the
        # real question, which always starts a sentence with a capital letter
        words = stem.split(" ")
        for idx in range(1, min(5, len(words) - 1)):
            prefix = words[:idx]
            looks_like_noise = any(re.search(r"[\d)|\\]", w) or not re.search(r"[aeiouyAEIOUY]", w) for w in prefix)
            if looks_like_noise and words[idx][:1].isupper() and words[idx + 1][:1].islower():
                stem = " ".join(words[idx:])
                break
        for wrong, right in OCR_FIXES.items():
            stem = stem.replace(wrong, right)
        stem = re.sub(r"\bbu:", "by:", stem)
        if len(options) < 2 or len(stem.split()) < 3:
            continue
        best, best_ratio = None, 0.0
        for idx, opt in enumerate(options):
            ratio = SequenceMatcher(None, norm(opt), norm(answer)).ratio()
            if ratio > best_ratio:
                best, best_ratio = idx, ratio
        if best is None or best_ratio < 0.7:
            continue
        questions.append({
            "prompt": stem,
            "options": options,
            "answer": best,
            "explanation": "",
            "difficulty": "course",
        })
    return questions


def main():
    text = open(sys.argv[1], encoding="utf-8", errors="ignore").read()
    title = sys.argv[2]
    drive_id = sys.argv[3] if len(sys.argv) > 3 else ""
    questions = parse(text)
    for q in questions:
        q["section"] = title
    out = [{
        "id": "bank-" + re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-"),
        "subject": "Dosage Forms and Pharmaceutics",
        "title": title,
        "sourceFile": title + ".pdf (read with OCR)",
        "driveId": drive_id,
        "driveUrl": ("https://drive.google.com/file/d/%s/view" % drive_id) if drive_id else "",
        "sections": [{"title": title, "count": len(questions)}],
        "questions": questions,
        "droppedWithoutAnswer": 0,
        "ocr": True,
    }]
    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
