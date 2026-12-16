#!/usr/bin/env python3
"""Parse the course's own MCQ question banks.

These banks are written by the course, not generated, so they ship as-is and
keep their answer keys. Four layouts appear across the files, so the parser
works from question numbering plus a set of answer-key shapes rather than one
fixed template.

Usage: python3 tools/parse_banks.py <dir-with-bank-txt> > parsed.json
"""
import json
import os
import re
import sys

Q_NUM_ONLY = re.compile(r"^(\d{1,3})[.)]?$")
Q_NUM_STEM = re.compile(r"^(\d{1,3})[.)]\s+(\S.*)$")
OPTION = re.compile(r"^([A-D])[).]\s*(.*)$")
Q_NUM_SPACE = re.compile(r"^(\d{1,3})\s+([A-Z(].{4,})$")
KEY_LECTURE = re.compile(r"^Answers?\s*·\s*Lecture\s+(\d+)", re.I)
LECTURE = re.compile(r"^(Lecture\s+\d+.*|Section\b.*|Answers?\s*·.*)$", re.I)
KEY_HEAD = re.compile(r"^(answer key|answers?\b.*|#\s*Ans|.*Correct answer.*)$", re.I)


def read_lines(path):
    with open(path, encoding="utf-8", errors="ignore") as fh:
        return [ln.rstrip() for ln in fh]


def split_question_and_key(lines):
    for i, ln in enumerate(lines):
        s = ln.strip()
        if re.match(r"^answer key$", s, re.I) or re.match(r"^answers?\s*·", s, re.I) or s in ("#", "Ans") or "Correct answer" in s:
            return lines[:i], lines[i:]
    return lines, []


def parse_questions(lines):
    sections, cur = [], None
    i = 0
    while i < len(lines):
        raw = lines[i].strip()
        if not raw or " | " in raw or re.match(r"^\d+\s*/\s*\d+$", raw):
            i += 1
            continue
        if LECTURE.match(raw) and not Q_NUM_STEM.match(raw):
            cur = {"title": raw, "questions": []}
            sections.append(cur)
            i += 1
            continue
        num, stem = None, ""
        m = Q_NUM_ONLY.match(raw)
        if m:
            num = int(m.group(1))
            i += 1
            buf = []
            while i < len(lines) and not OPTION.match(lines[i].strip()):
                if lines[i].strip():
                    buf.append(lines[i].strip())
                i += 1
            stem = " ".join(buf)
        else:
            m = Q_NUM_STEM.match(raw)
            if not m:
                m2 = Q_NUM_SPACE.match(raw)
                if m2:
                    nxt = next((l.strip() for l in lines[i + 1:] if l.strip()), "")
                    if OPTION.match(nxt):
                        m = m2
            if m and len(raw) < 400:
                num = int(m.group(1))
                stem = m.group(2).strip()
                i += 1
                while i < len(lines) and not OPTION.match(lines[i].strip()) and not Q_NUM_ONLY.match(lines[i].strip()):
                    if lines[i].strip():
                        stem += " " + lines[i].strip()
                    i += 1
        if num is None:
            i += 1
            continue
        options = []
        while i < len(lines) and len(options) < 4:
            s = lines[i].strip()
            if not s:
                i += 1
                continue
            mo = OPTION.match(s)
            if not mo:
                break
            options.append(mo.group(2).strip())
            i += 1
            while (
                i < len(lines)
                and lines[i].strip()
                and not OPTION.match(lines[i].strip())
                and not Q_NUM_ONLY.match(lines[i].strip())
                and not Q_NUM_STEM.match(lines[i].strip())
            ):
                options[-1] += " " + lines[i].strip()
                i += 1
        if len(options) == 4 and stem and cur is not None:
            cur["questions"].append({"num": num, "prompt": stem, "options": options})
    return [s for s in sections if s["questions"]]


def parse_key(lines):
    """Returns (flat answers, answers per lecture). Two shapes: '12. B – note'
    inline, or a table of number / letter / note. Banks that restart numbering
    each lecture also restart the key each lecture, so they are kept apart."""
    answers, per_lecture, current, i = {}, {}, None, 0
    while i < len(lines):
        s = lines[i].strip()
        ml = KEY_LECTURE.match(s)
        if ml:
            current = int(ml.group(1))
            per_lecture.setdefault(current, {})
            i += 1
            continue
        m = re.match(r"^(\d{1,3})[.)]?\s*([A-D])\s*[–\-—:.]?\s*(.*)$", s)
        if m and len(s) < 400:
            entry = {"letter": m.group(2), "note": m.group(3).strip()}
            answers[int(m.group(1))] = entry
            if current is not None:
                per_lecture[current][int(m.group(1))] = entry
            i += 1
            continue
        m = Q_NUM_ONLY.match(s)
        if m:
            num = int(m.group(1))
            j = i + 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            if j < len(lines):
                ml = re.match(r"^([A-D])$", lines[j].strip())
                if ml:
                    letter = ml.group(1)
                    j += 1
                    note = []
                    while j < len(lines) and not Q_NUM_ONLY.match(lines[j].strip()) and not re.match(r"^(Answers?\s*·|Lecture\s+\d+|#)", lines[j].strip()):
                        if lines[j].strip():
                            note.append(lines[j].strip())
                        j += 1
                    entry = {"letter": letter, "note": " ".join(note).strip()}
                    answers[num] = entry
                    if current is not None:
                        per_lecture[current][num] = entry
                    i = j
                    continue
        i += 1
    return answers, per_lecture


def build(path):
    lines = read_lines(path)
    qlines, klines = split_question_and_key(lines)
    sections = parse_questions(qlines)
    answers, per_lecture = parse_key(klines)
    ordered = [q for s in sections for q in s["questions"]]
    matched = 0
    if per_lecture:
        for sec in sections:
            ml = re.search(r"Lecture\s+(\d+)", sec["title"])
            table = per_lecture.get(int(ml.group(1)), {}) if ml else {}
            for q in sec["questions"]:
                a = table.get(q["num"])
                if a:
                    q["answer"] = "ABCD".index(a["letter"])
                    q["explanation"] = a["note"]
                    matched += 1
    elif answers:
        keys = sorted(answers)
        if keys and len(keys) >= len(ordered) * 0.9 and keys[0] == 1:
            for q in ordered:
                a = answers.get(q["num"])
                if a:
                    q["answer"] = "ABCD".index(a["letter"])
                    q["explanation"] = a["note"]
                    matched += 1
        else:
            for idx, q in enumerate(ordered, start=1):
                a = answers.get(idx)
                if a:
                    q["answer"] = "ABCD".index(a["letter"])
                    q["explanation"] = a["note"]
                    matched += 1
    return {
        "file": os.path.basename(path),
        "sections": [{"title": s["title"], "questions": s["questions"]} for s in sections],
        "questions": len(ordered),
        "with_answer": matched,
        "key_entries": len(answers),
    }


if __name__ == "__main__":
    root = sys.argv[1] if len(sys.argv) > 1 else "/tmp"
    out = []
    for name in sorted(os.listdir(root)):
        if not name.endswith(".txt"):
            continue
        out.append(build(os.path.join(root, name)))
    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)
