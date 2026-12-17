#!/usr/bin/env python3
"""Merge parsed course banks with Drive metadata into tools/banks_parsed.json.

Only questions that carry a keyed answer ship; a question without the course's
answer would be a broken quiz item, so it is dropped rather than guessed.

Usage: python3 tools/merge_banks.py <parsed.json> <drive_inventory.json>
"""
import json
import os
import re
import sys

MAP = {
    "herbs-bank.txt": ("Herbs MCQ Booklet", "Pharmacognosy-II", "Pharmacognosy-II - Herbs MCQ Booklet"),
    "barks-bank.txt": ("Barks MCQ Booklet", "Pharmacognosy-II", "Pharmacognosy-II - Barks MCQ Booklet"),
    "physio-bank.txt": ("Mcq QuestionBank", "Physiology & Pathophysiology", "Physiology - MCQ QuestionBank"),
    "sw-bank.txt": ("Lecture 1-5 - Mcq QuestionBank", "Pharmaceutics-I", "Pharmaceutics-I - Lectures 1-5 MCQ QuestionBank"),
    "pharma-bank.txt": ("Lecture 1-5 - Mcq QuestionBank", "Scientific Writing & communication Skills", "Scientific Writing - Lectures 1-5 MCQ QuestionBank"),
}


def clean(title):
    """Drop the source's own '(45 questions)' tail; the app counts them itself."""
    return re.sub(r"\s*\(\d+\s*(?:questions?)?\)?\s*$", "", title).strip()


def main():
    parsed = {b["file"]: b for b in json.load(open(sys.argv[1], encoding="utf-8"))}
    inv = json.load(open(sys.argv[2], encoding="utf-8"))

    def find(name, subject):
        for f in inv:
            if f["mime"] == "application/vnd.google-apps.folder":
                continue
            if f["name"] == name and f["path"].split("/")[0] == subject:
                return f
        return None

    out = []
    for txt, (invname, subject, title) in MAP.items():
        bank = parsed.get(txt)
        if not bank:
            continue
        questions, dropped = [], 0
        for sec in bank["sections"]:
            for q in sec["questions"]:
                if "answer" not in q:
                    dropped += 1
                    continue
                questions.append({
                    "prompt": q["prompt"],
                    "options": q["options"],
                    "answer": q["answer"],
                    "explanation": (q.get("explanation") or "").strip(),
                    "difficulty": "course",
                    "section": clean(sec["title"]),
                })
        if not questions:
            continue
        meta = find(invname, subject)
        out.append({
            "id": "bank-" + re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-"),
            "subject": subject,
            "title": title,
            "sourceFile": (meta["name"] + ".pdf") if meta else invname,
            "driveId": meta["id"] if meta else None,
            "driveUrl": ("https://drive.google.com/file/d/%s/view" % meta["id"]) if meta else "",
            "sections": [{"title": clean(s["title"]), "count": len([q for q in s["questions"] if "answer" in q])} for s in bank["sections"]],
            "questions": questions,
            "droppedWithoutAnswer": dropped,
        })
    # banks recovered by OCR keep the same shape, so they merge the same way
    ocr_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ocr_banks.json")
    if os.path.exists(ocr_path):
        with open(ocr_path, encoding="utf-8") as fh:
            out.extend(json.load(fh))

    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
