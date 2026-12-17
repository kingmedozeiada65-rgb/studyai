#!/usr/bin/env python3
"""Offline content builder for StudyAI.

Reads the plain text extracted from Ahmed's semester-3 lecture PDFs and writes
src/data/content.json: subjects, lectures, summaries, MCQs and flashcards.

Everything runs at build time. The app never calls an AI service at runtime, so
nothing shipped needs a key or an account.

Usage:  python3 tools/build_content.py <text-dir> > src/data/content.js
"""
import json
import os
import re
import subprocess
import sys
from collections import Counter

MANIFEST = {
    "Pathology - Lecture 1 - Circulatory Disturbances": ("Pathology", "Lecture 1 - Circulatory Disturbances", "lecture", "1nMl-7btOgQRGVM26lmWSmqjeDD3PtOlg"),
    "Pathology - Lecture 1 - Circulatory Disturbances - Mind Map": ("Pathology", "Lecture 1 - Mind Map", "summary", "1b1IaK9NkFnTLgs-730VYenMu9lxpax7k"),
    "Pathology - Lecture 2 - Pathology of Blood": ("Pathology", "Lecture 2 - Pathology of Blood", "lecture", "1xgwpNiTgrEgaROfKfE6K13OOgsjMQ2Mk"),
    "Pathology - Lecture 3 - CVS Part 1": ("Pathology", "Lecture 3 - CVS Part 1", "lecture", "13_PUxjJSfLFbkk2jL6n8IBGIgAWhs3PG"),
    "Pathology - Respiratory System - Revision Sheet": ("Pathology", "Respiratory System - Revision Sheet", "sheet", "1POwz0f0riOLM39MlHdytxT3XNYomREgp"),
    "Pathology - GIT - Revision Sheet": ("Pathology", "GIT - Revision Sheet", "sheet", "1i3W8b89GDBh6vLNHhh3tslnT1lvw7-8g"),
    "Pathology - CVS Part II - Revision Sheet": ("Pathology", "CVS Part II - Revision Sheet", "sheet", "1SJD7-rhZPuec3bpZdqyr661a8Aa2Uebl"),
    "Pathology - Circulatory Disturbances - Practical Slides": ("Pathology", "Circulatory Disturbances - Practical Slides", "practical", "1-c9plUphosyfGEf8hQUCIKmT7hPJdwCE"),
    "Pathology - Respiratory - Practical Slides": ("Pathology", "Respiratory - Practical Slides", "practical", "1U45y5VU1-VrOpLd5Dzk6C7vPDluimUBW"),
    "Pathology - GIT - Practical Slides": ("Pathology", "GIT - Practical Slides", "practical", "1t-q75geY0OiUYOWzdQUfM4t0L-1qf1cj"),
    "Pathology - Blood - Practical Slides": ("Pathology", "Blood - Practical Slides", "practical", "1T3FqYMn_yWALJLT9sBPhaT0gq3tTV8Qy"),
    "Pathology - CVS - Practical Slides": ("Pathology", "CVS - Practical Slides", "practical", "1ANxTJGoWBYSuUqopiXwi6zwD1n72n3Q2"),
    "Dosage Forms and Pharmaceutics - Pharmaceutics I - Practical Notes": ("Dosage Forms and Pharmaceutics", "Pharmaceutics I - Practical Notes", "practical", "1UYgijvtXfOy1nfR7_kaQ1O9KDCO6eo29"),
    "Dosage Forms I - Practical Master Revision Sheet": ("Dosage Forms and Pharmaceutics", "Practical Master Revision Sheet", "sheet", "1FfjLxtTH-kqZMNDIhYEN72tCamEc0LfM"),
    "Dosage Forms and Pharmaceutics - Surfactants and Emulsions - Quiz with Answers": ("Dosage Forms and Pharmaceutics", "Surfactants and Emulsions - Quiz with Answers", "quiz", "1ePlPAju7EFv0Rq2O5eIIjB-5eBZbdsjS"),
    "Pharmaceutics-I - Practical Notes - Solved Assignments": ("Dosage Forms and Pharmaceutics", "Pharmaceutics I - Solved Assignments", "sheet", "1bVYB_0s8Af6ZQWAu7-BRyyeJjfxb4e-A"),
    "Pharmacognosy - Unorganized Drugs - Summary": ("Pharmacognosy", "Unorganized Drugs - Summary", "summary", "1ZMB02XKy8x5T-iWU4lma6IBmkBAqLhE6"),
    "Pharmacognosy - Anomalous Roots - Specimen Index": ("Pharmacognosy", "Anomalous Roots - Specimen Index", "sheet", "1QhcPrWTrcXLMX-2osBQBwv6QBaupXSzF"),
    "Organic Chemistry - Lecture 6 - Practice Questions": ("Organic Chemistry", "Lecture 6 - Practice Questions", "quiz", "1fwZF72ugcPBUgABdO5DnkUh-G13ycDWY"),
    "Organic Chemistry - Lecture 7 - Practice Questions": ("Organic Chemistry", "Lecture 7 - Practice Questions", "quiz", "1wr4wqdLo5gjObYVLjDNd8uSz6NZHJv_3"),
    "Analytical Chemistry - Labs 6-7 - Practical Reports": ("Analytical Chemistry", "Labs 6-7 - Practical Reports", "practical", "1HPKl2v52pyAlwkdCm87aGaTKi96POzdO"),
    # Semester 4: Physiology & Pathophysiology
    "Lecture 1 - Circulatory disturbances": ("Physiology & Pathophysiology", "Pathophysiology - Lecture 1 - Circulatory Disturbances", "lecture", "1CzR5Sx1ENiBB5bIGEhUu-BWOxpgNz1uS"),
    "Lecture 2 - Blood": ("Physiology & Pathophysiology", "Pathophysiology - Lecture 2 - Blood", "lecture", "15zcmt_JX9KDx_9sFpmNAxTv9WzMOXmHl"),
    "Lecture 3 - CVS pt1": ("Physiology & Pathophysiology", "Pathophysiology - Lecture 3 - CVS Part 1", "lecture", "1LUTWALxWPkULhsyGTmdCHn6Kw3DrRihc"),
    "Lecture 4 - CVS pt2": ("Physiology & Pathophysiology", "Pathophysiology - Lecture 4 - CVS Part 2", "lecture", "1hkKgEecznTRZSuwE5jTiTVy7k9l9xP_t"),
    "Lecture 5 - GIT": ("Physiology & Pathophysiology", "Pathophysiology - Lecture 5 - GIT", "lecture", "1sCDWZHWbIECpiHxVohJco97iE06qdQ44"),
    "Lecture 6 - Respiratory": ("Physiology & Pathophysiology", "Pathophysiology - Lecture 6 - Respiratory", "lecture", "1WCwFFo5YVvSyolq13l93BGDBpEas0xeT"),
    "Lecture 1 - Homeostasis, Body Fluids & Blood": ("Physiology & Pathophysiology", "Physiology - Lecture 1 - Homeostasis, Body Fluids & Blood", "lecture", "1LkmHQLBwVnPJBP_2xix-PDmDlFqkbxKt"),
    "Lecture 2 - Autonomic NS": ("Physiology & Pathophysiology", "Physiology - Lecture 2 - Autonomic Nervous System", "lecture", "1ntT-tMYdInxXhmOskKMyiSd-GOwNotov"),
    "Lecture 3 - Respiratory Physiology": ("Physiology & Pathophysiology", "Physiology - Lecture 3 - Respiratory", "lecture", "1k61Y0EDtloiYkSEgbWfLwhv6okZWdStZ"),
    "Lecture 4 - CVS Physiology": ("Physiology & Pathophysiology", "Physiology - Lecture 4 - Cardiovascular", "lecture", "1Q6pWUDgR3NI7jQNi8pBUMlu7sa1UqzB-"),
    "Lecture 5 - GIT Physiology": ("Physiology & Pathophysiology", "Physiology - Lecture 5 - GIT", "lecture", "1F4D4h1PgFXEswsShDTGnINu7Rnym0jtp"),
    "Blood": ("Physiology & Pathophysiology", "Pathology Practical - Blood", "practical", "1BRfPHg19ebPkKh3NBbF7adVNHSMsQDbH"),
    "CVS": ("Physiology & Pathophysiology", "Pathology Practical - CVS", "practical", "1PD_0duzAONFpH_ZmkVtGOc6JkIYQB7wu"),
    "Circulatory": ("Physiology & Pathophysiology", "Pathology Practical - Circulatory", "practical", "1Ue7m8LRyyhINbnbUy_BaiPAbQ90T7ZQE"),
    "GIT": ("Physiology & Pathophysiology", "Pathology Practical - GIT", "practical", "1wS2A9QaaHswnx_rgl-Z0xWkDHMssntaI"),
    "Respiratory": ("Physiology & Pathophysiology", "Pathology Practical - Respiratory", "practical", "1A_wkieek49SXqTS_rIuHXIYM6IRdNIAk"),
    "Practical Revision": ("Physiology & Pathophysiology", "Pathology Practical - Revision", "practical", "1Cl8zUgjJeftN2lJXrxUVtrpDPY4qy2cH"),
    "Pathology Practical OnePage": ("Physiology & Pathophysiology", "Pathology Practical - One Page Summary", "sheet", "1R1DenWemEZV3dFfsqwoW5G-38FhCsxY3"),
    "Pathology Practical OnePageA3": ("Physiology & Pathophysiology", "Pathology Practical - One Page (A3)", "sheet", "19gzD6_ih0D6cDO3G_4jF0BaUHuZuR4AR"),
    "EDITED Pathology Practical Revision": ("Physiology & Pathophysiology", "Pathology Practical - Edited Revision", "sheet", "1yP14KYly0qhzZOrQ7zikWqBFCKhUZVuv"),
    # Semester 4: Pharmacognosy-II
    "Lecture 1 - Herbs": ("Pharmacognosy-II", "Pharmacognosy-II - Lecture 1 - Herbs", "lecture", "1o1qJZZI-Fyh1_jOOqIR2m30q-UfPmGL2"),
    "Lecture 2 - Herbs Containing Volatile Oil and Alkaloids": ("Pharmacognosy-II", "Pharmacognosy-II - Lecture 2 - Volatile Oil and Alkaloid Herbs", "lecture", "1x7rUV8p3lNErgvD556OVHhCqluIUKkiH"),
    "Lecture 3 - Herbs containing Cannabis": ("Pharmacognosy-II", "Pharmacognosy-II - Lecture 3 - Cannabis", "lecture", "1ApNS9gOsEdvU2FQ4taR8DrgGGsNt1fha"),
    "Lecture 4 - Herbs Marines": ("Pharmacognosy-II", "Pharmacognosy-II - Lecture 4 - Marine Herbs", "lecture", "1i6lwDzFFHtBuUxDfB3GNtn5OQiHQzIDK"),
    "Lecture 5 - Barks pt.I": ("Pharmacognosy-II", "Pharmacognosy-II - Lecture 5 - Barks Part 1", "lecture", "1SAPRKxeM_A0edyNQ7HH6gWn5KHgWoi2Z"),
    "Lecture 6 - Barks pt.II": ("Pharmacognosy-II", "Pharmacognosy-II - Lecture 6 - Barks Part 2", "lecture", "1u-p3KUWH0gvXGSHlDBPXRme5NQH8Tzep"),
    "Lecture 7- Subterranean Organs": ("Pharmacognosy-II", "Pharmacognosy-II - Lecture 7 - Subterranean Organs 1", "lecture", "15Vt_o5Y5TKyBDen4Y4kXo0VLgfqDm1Bg"),
    "Lecture 8 - Subterranean Organs": ("Pharmacognosy-II", "Pharmacognosy-II - Lecture 8 - Subterranean Organs 2", "lecture", "1h0qvbzXlYR6_VVtEnyukY0Y30wKf1jXl"),
    "Lecture 9 - Subterranean Organs": ("Pharmacognosy-II", "Pharmacognosy-II - Lecture 9 - Subterranean Organs 3", "lecture", "1NZcRMJ3cMc4ZbPdrmIZoNnk22U4XNfAX"),
    "Lecture 10 - Unorganized Drugs": ("Pharmacognosy-II", "Pharmacognosy-II - Lecture 10 - Unorganized Drugs", "lecture", "1Ea2_pQb7rfska6dzLklrBCTkPqoLCxQb"),
    "Herbs StudyGuide": ("Pharmacognosy-II", "Pharmacognosy-II - Herbs Study Guide", "sheet", "1oZeesKbYBdyJlrVcqaKX80J7Smaz4EPF"),
    "Barks StudyGuide": ("Pharmacognosy-II", "Pharmacognosy-II - Barks Study Guide", "sheet", "1wj6dQxXpo-kfg0CApQFLXGrL0oiNkRfd"),
    "Herbs MasterTable": ("Pharmacognosy-II", "Pharmacognosy-II - Herbs Master Table", "sheet", "1iKfQw3kzMJ0u8d4-qzPH2Cu6v2QtEa4R"),
    "Barks MasterTable": ("Pharmacognosy-II", "Pharmacognosy-II - Barks Master Table", "sheet", "1cxI5Y6e0QHDO4pOco8-Vpefr34LUv-oE"),
    "Anomalous Root Comparison": ("Pharmacognosy-II", "Pharmacognosy-II - Anomalous Root Comparison", "sheet", "1W4xArkHmCK9VC7r6tvQsfmxW8DxfP-zS"),
    "Herbs Chemical tests": ("Pharmacognosy-II", "Pharmacognosy-II - Herbs Chemical Tests", "sheet", "1FYBA2aC-m8zbteijQEeO9658ZzM4jfxW"),
    "Pharmacognosy-II - Practical Manual": ("Pharmacognosy-II", "Pharmacognosy-II - Practical Manual", "practical", "1c0lyVpnZZvbXSc9EAvG_TjtpBRkvAcFb"),
    "Cogno-II Practical Sheet Revision": ("Pharmacognosy-II", "Pharmacognosy-II - Practical Sheet Revision", "practical", "1phpqpE4qZHQhwNeDH5EdKvIWr6JNkRJA"),
    # Semester 4: Pharmaceutics-I
    "Lecture 1 - Introduction to Liquid Dosage Forms": ("Pharmaceutics-I", "Pharmaceutics-I - Lecture 1 - Liquid Dosage Forms", "lecture", "1Wz4Yuk4usfZFGjw3mM7X_A7Q1NKBngOX"),
    "Lecture 2 - Non-Aqueous Solvents": ("Pharmaceutics-I", "Pharmaceutics-I - Lecture 2 - Non-Aqueous Solvents", "lecture", "1AQlqRsR7_pWUrZ8x4joXdEhOKOlCrKx4"),
    "Lecture 3": ("Pharmaceutics-I", "Pharmaceutics-I - Lecture 3", "lecture", "1LzUijzGrU3K26lMjyZflZyDYnbDnmPZy"),
    "Lecture 4": ("Pharmaceutics-I", "Pharmaceutics-I - Lecture 4", "lecture", "101grhgvK_IBZ4STpPoKonFi9WZ15E6W7"),
    "Lecture 5 - Suspension": ("Pharmaceutics-I", "Pharmaceutics-I - Lecture 5 - Suspension", "lecture", "1xs_LipgPegYVN_l5SL2s0WHY0UzubQMG"),
    "Lecture 7 - Suspension’s Excipients and manufacture": ("Pharmaceutics-I", "Pharmaceutics-I - Lecture 7 - Suspension Excipients and Manufacture", "lecture", "1tvG6_zi7rExZ0QTNwLzRwZDg76RuiEbY"),
    "Lecture 8 - Colloidal Dispersion": ("Pharmaceutics-I", "Pharmaceutics-I - Lecture 8 - Colloidal Dispersion", "lecture", "1x5yKYc2B-MryCQUCx6k7mZ76JkkPUTkv"),
    "Lecture 9 - Part1 Emulsion": ("Pharmaceutics-I", "Pharmaceutics-I - Lecture 9 - Emulsions Part 1", "lecture", "1zt_xT7WXfbNVzT8lUaZiDYt0GnpB9w_i"),
    "Lecture 10 - Part2 Emulsions": ("Pharmaceutics-I", "Pharmaceutics-I - Lecture 10 - Emulsions Part 2", "lecture", "1pm9PrmTNnQIhRNf98IbqPc6wYAD_IT-n"),
    "Lecture 11 - Part3 Emultions": ("Pharmaceutics-I", "Pharmaceutics-I - Lecture 11 - Emulsions Part 3", "lecture", "1OJ-qys6joFpst_1CFwYVLPUDUONmrTIE"),
    "Lectures 1-5 - MindMaps": ("Pharmaceutics-I", "Pharmaceutics-I - Lectures 1-5 Mind Maps", "sheet", "17xfJGKrAcH3Cm0FuI6oHnSz2noIymsvm"),
    "Lectures 7-10 - MindMaps": ("Pharmaceutics-I", "Pharmaceutics-I - Lectures 7-10 Mind Maps", "sheet", "1UhAUmjpWGgLP1_VQnM3odpYpnG29tbGN"),
    "Lecture 1-5 - Essay Questions": ("Pharmaceutics-I", "Pharmaceutics-I - Lectures 1-5 Essay Questions", "quiz", "1VPw52ZWtL63BlgNnaTcYj2HHP55HH6fm"),
    "Definitions": ("Pharmaceutics-I", "Pharmaceutics-I - Definitions", "sheet", "1ekwNmKh-YGlJkLVVxpM6iL2RQpHxo87x"),
    "Practical Calculations- StudyGuide": ("Pharmaceutics-I", "Pharmaceutics-I - Practical Calculations Study Guide", "sheet", "1sRtJeSYgO24phYUqUy62RyGrnj1XEjb4"),
    "Practical Notes - Solved": ("Pharmaceutics-I", "Pharmaceutics-I - Practical Notes Solved", "practical", "1a_8rRvOOntCSLFZjYtJHo3clPlhl3qUo"),
    "Pharmaceutics I - Practical Notes": ("Pharmaceutics-I", "Pharmaceutics-I - Practical Notes", "practical", "1tZA0nGWGwVWXmYXcre2KAocQV2o_MHfi"),
    # Semester 4: Organic Chemistry-III, Analytical Chemistry-III, Scientific Writing
    'Lecture 1,2 - Introduction to Spetroscopy': ('Organic Chemistry-III', 'Organic-III - Lectures 1-2 - Introduction to Spectroscopy', 'lecture', '1JvXYyxO2njIcQVIrQLCITXmuQb-gzVVt'),
    'lecture 3,4 - NMR Spectroscopy': ('Organic Chemistry-III', 'Organic-III - Lectures 3-4 - NMR Spectroscopy', 'lecture', '1aO5omlKBYhm_LeyBz-VMgL-o823F3zOT'),
    'lecture 5 - C13 NMR Spectroscopy': ('Organic Chemistry-III', 'Organic-III - Lecture 5 - 13C NMR Spectroscopy', 'lecture', '1hhRY2lOAljqr4smroXBGzmFVdBzboTtW'),
    'lecture 5 - Mass Spectroscopy': ('Organic Chemistry-III', 'Organic-III - Lecture 5 - Mass Spectroscopy', 'lecture', '1wilTXckWpammjIyV5Boe5I0V3ZVy8l3Z'),
    'Lecture 6 - Nomenclature of Monoheterocyclic Compounds': ('Organic Chemistry-III', 'Organic-III - Lecture 6 - Monoheterocyclic Nomenclature', 'lecture', '1PWBhY6tfFc253n5gLdOO6ky6jUTsRjIm'),
    'Lecture 7 - Nomenclature of Fused heterocyclic compounds': ('Organic Chemistry-III', 'Organic-III - Lecture 7 - Fused Heterocyclic Nomenclature', 'lecture', '1QXkdZ1P6aN2W6dIpUJ6zjW6VNgkawRQG'),
    'Lecture 8 - Five Membered Rings': ('Organic Chemistry-III', 'Organic-III - Lecture 8 - Five Membered Rings', 'lecture', '12jpfrYf-fLRTnGsN67cfjx3AFFdj28Eo'),
    'Lecture 9 - Six membered Rings': ('Organic Chemistry-III', 'Organic-III - Lecture 9 - Six Membered Rings', 'lecture', '1Ti0lAFNVSi3YBEg6IxghpoRXcyJcQntj'),
    'Lecture 10 - Carbohydrates': ('Organic Chemistry-III', 'Organic-III - Lecture 10 - Carbohydrates', 'lecture', '1wpUckcv6E8L6VDTJuWdWE6w2rii_JfQy'),
    'Pyrrole vs Furan vs Thiophene': ('Organic Chemistry-III', 'Organic-III - Pyrrole vs Furan vs Thiophene', 'sheet', '1E13YjKJjhX48pqBhp1XH0G_BjXr-EewX'),
    'Spectroscopy Tables One Page': ('Organic Chemistry-III', 'Organic-III - Spectroscopy Tables', 'sheet', '1uHAJI4_yqAc2XWfmuL3L7Ic6FtpdxaGb'),
    'Heterocyclic Nomenclature Revision': ('Organic Chemistry-III', 'Organic-III - Heterocyclic Nomenclature Revision', 'sheet', '1Q8D0TitNYWg7gb8xv15NpDzT-Q-IV1FX'),
    'IR Lab Exercises': ('Organic Chemistry-III', 'Organic-III - IR Lab Exercises', 'practical', '1-MNnawTj4bJL6lUtQBqaeTds4RgPM6eb'),
    'NMR Lab Exercises': ('Organic Chemistry-III', 'Organic-III - NMR Lab Exercises', 'practical', '1hDOZGxpt6A8shG83mKsJj5NadXb_K_Vq'),
    'Organic-III - Practical Notes': ('Organic Chemistry-III', 'Organic-III - Practical Notes', 'practical', '1uPFi91LQP5Y7ncWlqVOcjXi8qe1A3o8p'),
    'Organic-III - Practical Sheet': ('Organic Chemistry-III', 'Organic-III - Practical Sheet', 'practical', '1HzWDo-BdvbaEfmpdXdnqj9zIjKP7IWQe'),
    'Tutorial 1 - Hetero': ('Organic Chemistry-III', 'Organic-III - Heterocycle Tutorial 1', 'quiz', '1Xgcq5szTuycYaHHJHp_6-gHzzD6O4lJU'),
    'Hetero Tutorial 1 - Solved': ('Organic Chemistry-III', 'Organic-III - Heterocycle Tutorial 1 Solved', 'quiz', '1zEZgkuseHHfY6C3BdN_cOYVff0I3XmCy'),
    'Tutorial 2 - Hetero': ('Organic Chemistry-III', 'Organic-III - Heterocycle Tutorial 2', 'quiz', '1WfjmHlogWqBQdUD4bdr_h3wBqBvHfOq1'),
    'Hetero Tutorial 2 - Solved': ('Organic Chemistry-III', 'Organic-III - Heterocycle Tutorial 2 Solved', 'quiz', '1nE3JJ3BaThvKhjzxng8NcE0W7hsfl2nV'),
    'Final Revision Hetero': ('Organic Chemistry-III', 'Organic-III - Heterocycle Final Revision', 'quiz', '17L-tncT40C-3mLSy64_cBkevVHPCnQ8F'),
    'Final Revision Hetero Solved': ('Organic Chemistry-III', 'Organic-III - Heterocycle Final Revision Solved', 'quiz', '13SGIpFExeXMfdHePr9pCno7opzyA1l9r'),
    'Assignment - Spectroscopy': ('Organic Chemistry-III', 'Organic-III - Spectroscopy Assignment', 'quiz', '1HxDOqAG8KuknbthL0D3FW36FWv1gP1It'),
    'Tutorial 1 - IR Spectroscopy': ('Organic Chemistry-III', 'Organic-III - Tutorial 1 - IR Spectroscopy', 'quiz', '1dosbXWcjmL_7i8TkONDhjzh0Cc9Jovvp'),
    'Tutorial 2 - NMR Spectroscopy': ('Organic Chemistry-III', 'Organic-III - Tutorial 2 - NMR Spectroscopy', 'quiz', '1VY203kXpzPZVB9e0k2KNh4PaRyxgz-Qg'),
    'Tutorial 3 - spectroscopy': ('Organic Chemistry-III', 'Organic-III - Tutorial 3 - Spectroscopy', 'quiz', '1KX9tb-mF8Ko_psx0FgAunB3JW4nuYWBf'),
    'Tutorial 3 - Solved': ('Organic Chemistry-III', 'Organic-III - Tutorial 3 Solved', 'quiz', '1UU4btcmV9s0qWeS6YA1M9Ylt4uONprFb'),
    'Final Revision Spectroscopy': ('Organic Chemistry-III', 'Organic-III - Spectroscopy Final Revision', 'quiz', '17iZpKNCQNwiV9clxuVu5IsgVvzvdZLCy'),
    'Final Revision Spectroscopy - Solved': ('Organic Chemistry-III', 'Organic-III - Spectroscopy Final Revision Solved', 'quiz', '18jWvn8xD7QTri4-IUXQpfpWYLiR5lJa8'),
    'Tutorial 1 - Solved': ('Organic Chemistry-III', 'Organic-III - Tutorial 1 Solved', 'quiz', '1UabjnpIGqxACahRbvmSdtNYzcloxP30a'),
    'Tutorial 2 - Solved': ('Organic Chemistry-III', 'Organic-III - Tutorial 2 Solved', 'quiz', '1zgB0ZtS5mI4_FP5x2t8h58TzeuckP6uv'),
    'Lecture 1 - Redox pt.1': ('Analytical Chemistry-III', 'Analytical-III - Lecture 1 - Redox Part 1', 'lecture', '13eBizAi4Sh6dVcePzpC2CC1xJHyX5PAS'),
    'Lecture 2 - Redox pt.2': ('Analytical Chemistry-III', 'Analytical-III - Lecture 2 - Redox Part 2', 'lecture', '1T82lbv1WXTSYfrITqOnpJqgGz6edVj0W'),
    'Lecture 3 - Redox pt.3': ('Analytical Chemistry-III', 'Analytical-III - Lecture 3 - Redox Part 3', 'lecture', '19hA8ayIuzzSnmL170w5QkVXsmppIJ3Hc'),
    'Lecture 4 - Redox pt.4': ('Analytical Chemistry-III', 'Analytical-III - Lecture 4 - Redox Part 4', 'lecture', '11585wDE9o-QXzWaiMNslYlPQ75viiI8E'),
    'Lecture 5 - Conductometry': ('Analytical Chemistry-III', 'Analytical-III - Lecture 5 - Conductometry', 'lecture', '1heAVweXq1w-Hyv6rN2j_IPwcPcy-CYR2'),
    'Lecture 6 - Potentiometry': ('Analytical Chemistry-III', 'Analytical-III - Lecture 6 - Potentiometry', 'lecture', '1elsFWDLg0dP1t4dxNsjjPqZdmuCRyYW4'),
    'Lecture 7 - Voltammetry': ('Analytical Chemistry-III', 'Analytical-III - Lecture 7 - Voltammetry', 'lecture', '14Xnojn6hAOPadmiY6VwA6YLnftYyf3qZ'),
    'Lecture 8 - Water Analysis': ('Analytical Chemistry-III', 'Analytical-III - Lecture 8 - Water Analysis', 'lecture', '1_X8U9G_uanh_mq88RJk6vfsDVb6WT2dh'),
    'Lecture 9': ('Analytical Chemistry-III', 'Analytical-III - Lecture 9', 'lecture', '1koGDY2u-zvVweTumjItVtw6I_TpIHJC0'),
    'Lecture 10': ('Analytical Chemistry-III', 'Analytical-III - Lecture 10', 'lecture', '155ozkhFyJAAM1tTQsqHiJnuVfSUeDHwz'),
    'Analytical - Practical Notes': ('Analytical Chemistry-III', 'Analytical-III - Practical Notes', 'practical', '1eVQ8wzodjxr0OQ1Ooq2nVxGp-FDjSYbs'),
    'Graphs Study Guide': ('Analytical Chemistry-III', 'Analytical-III - Graphs Study Guide', 'sheet', '1AIEI5O3Enni7k8UCz5BlfTXmW6YnWLa1'),
    'Lecture 1': ('Scientific Writing & communication Skills', 'Scientific Writing - Lecture 1', 'lecture', '1_8JYmFLc6Qp2ckXoX9D-Z8aWg24ULSyy'),
    'Lecture 2': ('Scientific Writing & communication Skills', 'Scientific Writing - Lecture 2', 'lecture', '1jDvKMw2apfTPPhxr8ysaOjFNYRA9nUAU'),
    'Lecture 3 - Abstract & Introduction': ('Scientific Writing & communication Skills', 'Scientific Writing - Lecture 3 - Abstract and Introduction', 'lecture', '1NviyLuduQvDXjSYLS_c_TYsfI7XnW0O1'),
    'Lecture 4 - Methods, Results, Tables & Figure': ('Scientific Writing & communication Skills', 'Scientific Writing - Lecture 4 - Methods, Results, Tables and Figures', 'lecture', '1FLyf5pdhoQMNb5RHoR6zpyNkqD4Y5hhW'),
    'Lecture 5 - Discussion, Conclusion, References & Finishing the Paper': ('Scientific Writing & communication Skills', 'Scientific Writing - Lecture 5 - Discussion, Conclusion and References', 'lecture', '1lwsEclQPBgX9yRAkN_8Ml38PMo-lQMme'),
    'Lecture 6': ('Scientific Writing & communication Skills', 'Scientific Writing - Lecture 6', 'lecture', '1aeE-y2N7gltzRK1bL8Mj4qvOTI9ozO3W'),
    'Lecture 7': ('Scientific Writing & communication Skills', 'Scientific Writing - Lecture 7', 'lecture', '1qV2S8WRuun1A8pc95AN5IRrVUHevAGMy'),
    'Lecture 8 - Communication Skills': ('Scientific Writing & communication Skills', 'Scientific Writing - Lecture 8 - Communication Skills', 'lecture', '113m0drSLJT7u0LYINAkCst0rEJv0c7nE'),
    'Lecture 9 - Communication Skills': ('Scientific Writing & communication Skills', 'Scientific Writing - Lecture 9 - Communication Skills', 'lecture', '1ziPSGQ4CwG3KjLqvEElwZC9lcT69DUU2'),
    'Lecture 1-5 - Mindmaps': ('Scientific Writing & communication Skills', 'Scientific Writing - Lectures 1-5 Mind Maps', 'sheet', '1ZgXHsSXrrYmqvcp9jZUocLuEnbkouu2g'),
    'Tutorial 1 - SW': ('Scientific Writing & communication Skills', 'Scientific Writing - Tutorial 1', 'practical', '1wy0-f6qFKzTJ5PiRlQAsRYmSz2eD0Qgu'),
    'Tutorial 2 - SW': ('Scientific Writing & communication Skills', 'Scientific Writing - Tutorial 2', 'practical', '1ebeY7YjptySnDlw9QrmIFPL6r2i_c9ne'),
    'Tutorial 3 - SW': ('Scientific Writing & communication Skills', 'Scientific Writing - Tutorial 3', 'practical', '1TavZe_mRT3yqz-_9v68mBD9NdhirVPRa'),
    'Tutorial 4 - SW': ('Scientific Writing & communication Skills', 'Scientific Writing - Tutorial 4', 'practical', '1OpY7fO1U2jwZTI0evIQ0i5pTS7cewzKJ'),
    'Tutorial 5 - SW': ('Scientific Writing & communication Skills', 'Scientific Writing - Tutorial 5', 'practical', '1gCFnTkHPg_MI43kXJ3D_TC4ApJD4Dlsv'),
    'Tutorial 6 - SW': ('Scientific Writing & communication Skills', 'Scientific Writing - Tutorial 6', 'practical', '1qF5Ee5KqC62bXxROfjFnf_Jyja7c-UKQ'),
    'Tutorial 7 - SW': ('Scientific Writing & communication Skills', 'Scientific Writing - Tutorial 7', 'practical', '13z0iUHkbbGZbfeDt5ceIpch-815UhDs7'),
    'Tutorial 8 - SW': ('Scientific Writing & communication Skills', 'Scientific Writing - Tutorial 8', 'practical', '1074GA9HY_vJJUsFTVrzXr3FQ_j2qyk75'),
    'Tutorial 9 - SW': ('Scientific Writing & communication Skills', 'Scientific Writing - Tutorial 9', 'practical', '1aWrdWM-XCbIsQ5sZmic8YkYBgaydI6EI'),
}

# Added after the coverage audit: files that were genuinely missing from the app.
MANIFEST.update({
    "Lab 1 - Mentha & Thyme": ("Pharmacognosy-II", "Pharmacognosy-II - Lab 1 - Mentha and Thyme", "practical", "1-pA-VukdhO4FYsoD1kBo0AqTn3Bvhpbm"),
    "Lab 2 - Hyoscyamus & Vinca": ("Pharmacognosy-II", "Pharmacognosy-II - Lab 2 - Hyoscyamus and Vinca", "practical", "1TXTMxSwR6rwDz-y6HtGdu220BRk2jm_K"),
    "Lab 3 - Cinchona Bark": ("Pharmacognosy-II", "Pharmacognosy-II - Lab 3 - Cinchona Bark", "practical", "1CXibuLKwVcgpIEsZZTUWTvjUlEoydr-I"),
    "Lab 4 - Cinnamon & Cassia": ("Pharmacognosy-II", "Pharmacognosy-II - Lab 4 - Cinnamon and Cassia", "practical", "1wy_UQ1uH9e5sCEgp4sN95sR7cs-WMVOn"),
    "Lab 5 - Quassia & Galls": ("Pharmacognosy-II", "Pharmacognosy-II - Lab 5 - Quassia and Galls", "practical", "1LVj5gmDZ4dZV4_eVWWTrZvTGC27iREsR"),
    "Lab 6": ("Pharmacognosy-II", "Pharmacognosy-II - Lab 6", "practical", "1PEwwW-EGrVKY9jUDfnx9OCYOKRCQqvd-"),
    "Lab 7 - Ginger": ("Pharmacognosy-II", "Pharmacognosy-II - Lab 7 - Ginger", "practical", "1eMvmpNzwIxrmJHU2JMtoP3Q_1fifU_-0"),
    "Lab 8 - Unorganized Drugs": ("Pharmacognosy-II", "Pharmacognosy-II - Lab 8 - Unorganized Drugs", "practical", "1qhBES7NjMXcaYkNQVnbifT-ZZK3bZ4BD"),
    "Practical sheet revision": ("Pharmacognosy-II", "Pharmacognosy-II - Practical Sheet Revision (Full)", "practical", "1qnRZI8_e_mHKj1khjjZCZ9KkRzGnz4Ps"),
    "Herbs Flashcards": ("Pharmacognosy-II", "Pharmacognosy-II - Herbs Flashcards", "cards", "1fykQOUgFGJpDIQ8eslVnDLjn8Cnhq0nU"),
    "Herbs Essay & Short Answers": ("Pharmacognosy-II", "Pharmacognosy-II - Herbs Essay and Short Answers", "quiz", "1RnP7v1sgyoOEJnXlr7v0PbrGB8S8Iz8p"),
    "Lab 1 - Examination of the pulse": ("Physiology & Pathophysiology", "Physiology - Lab 1 - Examination of the Pulse", "practical", "1fXIHNQJIXY2rodIod7Y-XWVV44W_fkUQ"),
    "Lab 2 - Measurement of Arterial Blood Pressure": ("Physiology & Pathophysiology", "Physiology - Lab 2 - Arterial Blood Pressure", "practical", "1kx_Fh3RBPjXUdx0UzLUCqG4Hw-FFmF4c"),
    "Lab 3 - Spirometer": ("Physiology & Pathophysiology", "Physiology - Lab 3 - Spirometer", "practical", "1pGFQvpv1Bj1KYFXrmKAmXRPArom2iHyZ"),
    "Study Guide Physiology": ("Physiology & Pathophysiology", "Physiology - Study Guide", "sheet", "16b0nkyWbYttSB1bvitWH5Jl2YyWraiRT"),
    "Quiz 1 Physiology": ("Physiology & Pathophysiology", "Physiology - Quiz 1", "quiz", "1-XgOBN5Wss5X0V7Y5nEoRTEvwt0s90Mx"),
})






BANKS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "banks_parsed.json")


# decks with no text layer that were read with tesseract
OCR_STEMS = {
    "Lecture 8 - Communication Skills",
    "Lecture 9 - Communication Skills",
}


def course_banks():
    """The course's own MCQ booklets, parsed by tools/parse_banks.py. These are
    the course's questions with the course's answer key, so they are kept apart
    from anything generated."""
    if not os.path.exists(BANKS_PATH):
        return []
    with open(BANKS_PATH, encoding="utf-8") as fh:
        return json.load(fh)


HANDWRITTEN_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "handwritten.json")


def handwritten_sets():
    """Decks written by hand for files whose extracted text is too thin for the
    generator. They follow the same shape, so the app cannot tell them apart
    except by the curated flag."""
    if not os.path.exists(HANDWRITTEN_PATH):
        return {}
    with open(HANDWRITTEN_PATH, encoding="utf-8") as fh:
        return json.load(fh)


# Library grouping: what kind of file this is, so a summary is never mistaken
# for the lecture he has to study.
CATEGORY = {
    "lecture": "lectures",
    "summary": "summaries",
    "sheet": "summaries",
    "quiz": "questions",
    "practical": "practical",
    "cards": "flashcards",
}

SUBJECT_META = {
    "Organic Chemistry-III": {"code": "OR3", "accent": "#E2884A"},
    "Analytical Chemistry-III": {"code": "AN3", "accent": "#C45C7C"},
    "Pharmacognosy-II": {"code": "PG2", "accent": "#2FA98C"},
    "Physiology & Pathophysiology": {"code": "PHP", "accent": "#C45C7C"},
    "Pharmaceutics-I": {"code": "PH1", "accent": "#3D7BFF"},
    "Scientific Writing & communication Skills": {"code": "SWC", "accent": "#E2884A"},
    "Pathology": {"code": "PAT", "accent": "#8175E8"},
    "Dosage Forms and Pharmaceutics": {"code": "PHM", "accent": "#3D7BFF"},
    "Pharmacognosy": {"code": "PHG", "accent": "#2FA98C"},
    "Organic Chemistry": {"code": "ORG", "accent": "#E2884A"},
    "Analytical Chemistry": {"code": "ANC", "accent": "#C45C7C"},
}

STOP = set("""a about above after again against all am an and any are as at be because been before being below between both but by can cannot could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with you your yours also may might must shall would using used use one two three four five fig figure table chapter lecture slide slides dr prof eg ie etc vs within among upon due per via page part first second third name type types term meaning example examples point points cause causes process features feature key drugs drug notes note summary revision sheet
""".split())

ARABIC = re.compile(r"[\u0600-\u06FF]")

# a point that stops on one of these was cut off by a page or table break
DANGLING = set("""the a an of in on at to for with and or but by from as that which who whose is are was were be been being into than then their its his her our your this these those not no such very more most less least""".split())

# words that make a useless card front
GENERIC_TERMS = set("""definition definitions section sections type types note notes example examples cause causes features feature summary source term terms meaning point points key keys table chapter lecture slide slides drug drugs name names process steps uses use side effects""".split())


def clean_lines(raw):
    raw = raw.replace("\f", "\n").replace("\u00ad", "")
    # slide decks often use Symbol/Wingdings bullets from the private-use area
    raw = re.sub(r"[\ue000-\uf8ff]", " ", raw)
    lines = [re.sub(r"\s{2,}", " ", ln).strip() for ln in raw.split("\n")]
    counts = Counter(ln for ln in lines if 3 <= len(ln) <= 70)
    out = []
    for ln in lines:
        if not ln:
            continue
        if ARABIC.search(ln):
            letters = len(re.findall(r"[A-Za-z\u0600-\u06FF]", ln))
            if letters == 0 or len(ARABIC.findall(ln)) > letters * 0.25:
                continue
        if counts[ln] >= 4 and len(ln) < 70:
            continue
        if re.search(r"\bpage\s*\d+\b", ln, re.I) and len(ln) < 40:
            continue
        if re.fullmatch(r"[\d\s./|–-]{1,14}", ln):
            continue
        if len(re.sub(r"[^A-Za-z]", "", ln)) < 3:
            continue
        out.append(ln)
    # merge wrapped lines: a line that ends without punctuation and the next starts lowercase
    merged = []
    for ln in out:
        prev = merged[-1] if merged else ""
        joins = ln[:1].islower()
        if prev and joins and not prev.endswith((".", ":", ";", "?", "!", ")")):
            merged[-1] = prev + " " + ln
        else:
            merged.append(ln)
    return merged


def make_points(lines):
    points, headings = [], []
    for ln in lines:
        is_heading = (
            2 <= len(ln.split()) <= 8
            and len(ln) <= 60
            and not ln.endswith((".", ";", ",", ":"))
            and (ln.isupper() or ln.istitle())
            and not re.match(r"^\d", ln)
        )
        if is_heading:
            headings.append(ln)
            continue
        for seg in re.split(r"\s*·\s*|;\s*", ln):
            seg = re.sub(r"^\s*(?:[•\-–]|\d+[A-Za-z]?\.?)\s+", "", seg).strip()
            seg = re.sub(r"^\d+[A-Za-z]?\s+", "", seg).strip()
            if len(seg.split()) < 5:
                continue
            letters = len(re.findall(r"[A-Za-z]", seg))
            if letters < len(seg) * 0.55:
                continue
            if len(re.findall(r"\d", seg)) > len(seg) * 0.35:
                continue
            if not seg[0].isalpha():
                continue
            if "|" in seg or seg.count("·") > 0:
                continue
            seg = re.sub(r"^(?:Definition|Def|Note|N\.B\.?|Important)\s*[:\-]\s*", "", seg)
            if not seg:
                continue
            if seg[0].islower():
                seg = seg[0].upper() + seg[1:]
            if not seg.endswith((".", "!", "?")):
                seg += "."
            last_word = re.sub(r"[.!?]+$", "", seg).split()[-1].lower()
            if last_word in DANGLING:
                continue
            if seg.count("→") and not re.search(r"→[^.]+[.!?]$", seg):
                continue
            points.append(seg)
    seen, uniq = set(), []
    for p in points:
        k = p.lower()[:70]
        if k in seen:
            continue
        seen.add(k)
        uniq.append(p)
    return uniq, headings


def term_counts(points):
    c = Counter()
    for p in points:
        for w in re.findall(r"\b[A-Za-z][A-Za-z-]{4,}\b", p):
            lw = w.lower()
            if lw in STOP:
                continue
            c[lw] += 1
    return c


def terms_from(points):
    words = Counter()
    for p in points:
        for w in re.findall(r"\b[A-Za-z][A-Za-z-]{4,}\b", p):
            lw = w.lower()
            if lw in STOP or lw.endswith(("ing", "ally")):
                continue
            words[lw] += 1
    return {w for w, c in words.items() if c >= 2}


def score(point, terms, idx, total):
    lw = re.findall(r"\b[A-Za-z][A-Za-z-]{3,}\b", point.lower())
    if not lw:
        return 0.0
    hits = sum(1 for w in lw if w in terms)
    density = hits / (len(lw) ** 0.5)
    positional = 1.0 if idx < total * 0.35 else 0.75
    length = 1.0 if 7 <= len(lw) <= 26 else 0.7
    signal = 1.3 if re.search(r"\b(is|are|refers to|means|defined as|causes|results in|characterized by|due to)\b", point, re.I) else 1.0
    return density * positional * length * signal


DEF_PATTERNS = [
    re.compile(r"^(?:The\s+)?([A-Z][A-Za-z0-9\- ]{2,42}?)\s*:\s*(.{25,300})$"),
    re.compile(r"^(?:The\s+)?([A-Z][A-Za-z0-9\- ]{2,42}?)\s+(?:is|are|refers to|means|is defined as|are defined as)\s+(.{25,300})$"),
    re.compile(r"^([A-Z][A-Za-z0-9 ]{2,42}?)\s+[–—]\s+(.{25,300})$"),
]


ADJECTIVAL = re.compile(r"^[A-Za-z-]+(ed|al|ous|ic|ized|ised|ary|ive|ant|ent|lar)$", re.I)
SUBTYPES = set("""physiological pathological acute chronic severe mild moderate primary secondary localized generalised generalized diffuse focal right left early late complete incomplete direct indirect local systemic""".split())
VERBISH = re.compile(r"\b(is|are|was|were|be|been|contains|contain|has|have|can|will|should|must|poured|written)\b", re.I)


def definitions(points, limit=12):
    """Definition cards. A short fragment that only makes sense under the term
    before it ("Generalized: large areas") is folded into that term instead of
    shipping as a broken card."""
    out, seen = [], set()
    last_term = None
    for p in points:
        for pat in DEF_PATTERNS:
            m = pat.match(p)
            if not m:
                continue
            term = m.group(1).strip(" ,.")
            body = m.group(2).strip()
            if len(term.split()) > 3 or term.lower() in STOP or term.lower() in GENERIC_TERMS:
                continue
            if VERBISH.search(term):
                continue
            if re.match(r"^\d", term):
                continue
            if len(body.split()) < 6:
                continue
            body_stripped = re.sub(r"[.!?]+$", "", body).strip()
            if re.search(r"[-,:;]$", body_stripped) or ",." in body or " is the only " in term.lower():
                continue
            if re.match(r"^(section|chapter|part|unit|figure|table|page)\b", term, re.I):
                continue
            if re.search(r"\d$", term):
                continue
            single = len(term.split()) == 1
            subtype = bool(ADJECTIVAL.match(term) or term.lower() in SUBTYPES)
            if subtype and not body[:1].islower():
                break
            fragment = bool(single and subtype and body[:1].islower() and len(body.split()) >= 4)
            if single and subtype and not fragment:
                break
            if fragment:
                if not last_term:
                    break
                label = "%s (%s)" % (last_term, term.lower())
                if label.lower() in seen:
                    break
                seen.add(label.lower())
                out.append({"term": label, "definition": body[:300]})
                break
            if term.lower() in seen:
                break
            seen.add(term.lower())
            out.append({"term": term, "definition": body[:300]})
            last_term = term
            break
        if len(out) >= limit:
            break
    return out


def repeated_phrase(p):
    """Diagram labels and duplicated slide text ("Based on the X Based on Y")
    make nonsense cards, so they are skipped."""
    words = re.findall(r"[a-z]+", p.lower())
    bigrams = list(zip(words, words[1:]))
    return len(bigrams) != len(set(bigrams))


def build_mcqs(points, terms, seed, limit=8, counts=None):
    # a short lecture simply cannot repeat a term three times, so ask less of it
    min_count = 3 if len(points) > 40 else 2
    pool = sorted(t for t in terms if 5 <= len(t) <= 20 and t not in GENERIC_TERMS and (not counts or counts.get(t, 0) >= min_count))
    rng, mcqs, used = seed, [], set()
    ranked = sorted(points, key=lambda x: (0 if re.search(r"\b(is|are|refers to|means|defined as)\b", x, re.I) else 1, -len(x.split())))
    for p in ranked:
        if len(mcqs) >= limit:
            break
        if len(p.split()) < 7 or repeated_phrase(p):
            continue
        low = p.lower()
        for t in pool:
            if t in used:
                continue
            hits = re.findall(r"\b%s\b" % re.escape(t), low)
            if len(hits) != 1:
                continue
            m = re.search(r"\b%s\b" % re.escape(t), p, re.I)
            shown = p[m.start():m.end()]
            distract = [d for d in pool if d != t and abs(len(d) - len(t)) <= 5 and d[:1] == t[:1] and d not in used][:3]
            if len(distract) < 3:
                distract = [d for d in pool if d != t and abs(len(d) - len(t)) <= 9 and d not in used][:3]
            if len(distract) < 3:
                break
            blanked = p[:m.start()] + "______" + p[m.end():]
            options = distract + [t]
            rng = (rng * 1103515245 + 12345) & 0x7FFFFFFF
            correct = rng % 4
            options[correct], options[3] = options[3], options[correct]
            words = len(p.split())
            mcqs.append({
                "prompt": blanked,
                "options": [o.capitalize() if shown[:1].isupper() else o for o in options],
                "answer": correct,
                "explanation": "From the lecture: \u201c%s\u201d" % p,
                "difficulty": "easy" if words <= 12 else ("hard" if words >= 24 else "medium"),
            })
            used.add(t)
            break
    return mcqs


def build_cards(points, defs, terms, limit=14, term_counts=None):
    cards = [{"front": d["term"], "back": d["definition"], "kind": "definition"} for d in defs]
    used = {d["term"].lower() for d in defs}
    for p in points:
        if len(cards) >= limit:
            break
        low = p.lower()
        if len(p.split()) < 7 or repeated_phrase(p) or re.search(r"\ba\.\s|\b[a-z]\.\s[A-Z]", p):
            continue
        for t in sorted(terms, key=len, reverse=True):
            if not (6 <= len(t) <= 20) or t in used:
                continue
            if term_counts and term_counts.get(t, 0) < 3:
                continue
            if t in GENERIC_TERMS:
                continue
            m = re.search(r"\b%s\b" % re.escape(t), low, re.I)
            if not m:
                continue
            blanked = p[:m.start()] + "______" + p[m.end():]
            if len(blanked.split()) < 6:
                continue
            cards.append({"front": blanked, "back": p[m.start():m.end()].capitalize(), "kind": "cloze"})
            used.add(t)
            break
    return cards[:limit]


def sparse_cards(points, limit=10):
    """Deck slides are often mostly pictures, so the few "Term: value" lines a
    file does have are the only facts in it. They still make honest recall
    cards; nothing is invented."""
    out, seen = [], set()
    for p in points:
        m = re.match(r"^([A-Z][A-Za-z '`&/-]{2,28}?)\s*[:\u2013-]\s*(.+)$", p)
        if not m:
            continue
        term, body = m.group(1).strip(" ,."), m.group(2).strip()
        if len(body.split()) < 2 or len(body) > 180 or len(term.split()) > 4:
            continue
        if term.lower() in STOP or term.lower() in seen or VERBISH.search(term):
            continue
        if re.match(r"^(page|figure|table|slide|section|chapter)\b", term, re.I):
            continue
        if re.match(r"^q\d+\b", term, re.I):
            continue
        words_in_term = re.findall(r"[a-z]+", term.lower())
        if len(words_in_term) != len(set(words_in_term)):
            continue
        if "___" in body or body.endswith("?") or body.endswith(":"):
            continue
        if len(body.split()) < 3:
            continue
        seen.add(term.lower())
        out.append({"front": term, "back": body[:300], "kind": "definition"})
        if len(out) >= limit:
            break
    return out


def displayable(p):
    """Slide furniture (diagram label runs, duplicated text, stray "a." bullets)
    reads as gibberish in a summary, so it never becomes a key point."""
    if len(p.split()) < 5:
        return False
    if repeated_phrase(p):
        return False
    if re.search(r"\ba\.\s|\b[a-z]\.\s[A-Z]", p):
        return False
    if re.search(r"\b[A-Z]{3,}\b[\s,]+\b[A-Z]{3,}\b", p):
        return False
    return True


def summarise(points, terms):
    points = [p for p in points if displayable(p)] or points
    total = max(1, len(points))
    scored = sorted(((score(p, terms, i, total), i, p) for i, p in enumerate(points)), reverse=True)
    picked, seen = [], set()
    for sc, i, p in scored:
        k = p.lower()[:60]
        if k in seen:
            continue
        seen.add(k)
        picked.append((i, p))
    picked.sort()
    ordered = [p for _, p in picked]
    key_points = ordered[:6]
    sections = []
    remaining = ordered[6:]
    if remaining:
        size = max(2, len(remaining) // 4)
        for n in range(0, min(len(remaining), size * 4), size):
            sections.append({"title": "Key ideas %d" % (len(sections) + 1), "points": remaining[n:n + size][:3]})
    return key_points, sections, ordered[6:14]


def main():
    text_dir = sys.argv[1] if len(sys.argv) > 1 else "/tmp/raw"
    subjects, lectures = {}, []
    handwritten = handwritten_sets()
    seen_signatures = {}
    for stem, (subject, title, kind, drive_id) in MANIFEST.items():
        path = os.path.join(text_dir, stem + ".txt")
        if not os.path.exists(path):
            continue
        raw = open(path, encoding="utf-8", errors="ignore").read()
        points, headings = make_points(clean_lines(raw))
        words = sum(len(p.split()) for p in points)
        pages = 0
        pdf = os.path.join("/downloads", stem + ".pdf")
        for candidate in (stem, stem + " ", stem + " .pdf"):
            path = os.path.join("/downloads", candidate)
            if not os.path.exists(pdf) and os.path.exists(path):
                pdf = path
                break
        if os.path.exists(pdf):
            try:
                info = subprocess.run(["pdfinfo", pdf], capture_output=True, text=True).stdout
                pages = int(re.search(r"Pages:\s+(\d+)", info).group(1))
            except Exception:
                pages = 0
        entry = {
            "id": re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-"),
            "subject": subject,
            "title": title,
            "kind": kind,
            "category": CATEGORY.get(kind, "lectures"),
            "category": CATEGORY.get(kind, "lectures"),
            "pages": pages,
            "words": words,
            "driveId": drive_id,
            "driveUrl": "https://drive.google.com/file/d/%s/view" % drive_id,
            "topics": headings[:8],
            "ready": len(points) >= 8,
        }
        # long enough to tell two lectures apart, short enough to catch the same
        # document uploaded twice under different names
        signature = re.sub(r"\s+", " ", " ".join(points[2:20]).lower())[:800]
        entry["_stem"] = stem
        if signature:
            owner = seen_signatures.get(signature)
            if owner is not None:
                # the solved copy carries the questions and the answers, so when
                # the two versions match it is the one worth keeping
                if "solved" in stem.lower() and "solved" not in owner.lower():
                    lectures = [l for l in lectures if l.get("_stem") != owner]
                else:
                    continue
            seen_signatures[signature] = stem
        if entry["ready"]:
            counts = term_counts(points)
            terms = terms_from(points)
            defs = definitions(points)
            key_points, sections, revision = summarise(points, terms)
            entry["summary"] = {"keyPoints": key_points, "sections": sections, "revision": revision, "definitions": defs}
            entry["mcqs"] = build_mcqs(points, terms, seed=abs(hash(stem)) % 9973, counts=counts)
            entry["cards"] = build_cards(points, defs, terms, term_counts=counts)
            entry["readingMinutes"] = max(2, round(words / 160))
            # a thin revision sheet is still worth shipping: two items of any kind
            # is more use to him than an empty screen
            if len(entry["mcqs"]) + len(entry["cards"]) < 2:
                extra = sparse_cards(points)
                seen = {c["front"].lower() for c in entry["cards"]}
                entry["cards"] += [c for c in extra if c["front"].lower() not in seen]
            entry["ready"] = (len(entry["mcqs"]) + len(entry["cards"])) >= 2
        if not entry["ready"] and 4 <= len(points) < 8:
            # too little prose to generate questions from, but the sheet may
            # still hold a handful of real "term: value" facts worth learning
            entry["summary"] = {"keyPoints": points[:8], "sections": [], "revision": [], "definitions": []}
            entry["cards"] = sparse_cards(points)
            entry["readingMinutes"] = max(2, round(words / 160))
            entry["ready"] = len(entry["cards"]) >= 2
        if stem in OCR_STEMS and entry.get("ready"):
            entry["ocr"] = True
        hand = handwritten.get(entry["id"])
        if hand:
            entry["summary"] = hand["summary"]
            entry["mcqs"] = hand["mcqs"]
            entry["cards"] = hand["cards"]
            entry["readingMinutes"] = max(2, round(words / 160))
            entry["ready"] = True
            entry["curated"] = True
        lectures.append(entry)

    for bank in course_banks():
        subject = bank["subject"]
        if subject not in subjects:
            meta = SUBJECT_META.get(subject, {"code": "GEN", "accent": "#8175E8"})
            subjects[subject] = {"name": subject, "code": meta["code"], "accent": meta["accent"], "lectures": 0, "ready": 0}
        subjects[subject]["lectures"] += 1
        subjects[subject]["ready"] += 1
        lectures.append({
            "id": bank["id"],
            "subject": subject,
            "title": bank["title"],
            "kind": "questionbank",
            "category": "banks",
            "pages": 0,
            "words": 0,
            "driveId": bank.get("driveId"),
            "driveUrl": bank.get("driveUrl", ""),
            "sourceFile": bank.get("sourceFile", ""),
            "topics": [],
            "ready": True,
            "courseAuthored": True,
            "sections": bank.get("sections", []),
            "mcqs": bank.get("questions", []),
            "cards": [],
            "summary": {"keyPoints": [], "sections": [], "revision": [], "definitions": []},
        })

    # a bank read with OCR replaces the scanned file it came from
    bank_drive_ids = {e["driveId"] for e in lectures if e.get("category") == "banks" and e.get("driveId")}
    lectures = [e for e in lectures if not (e.get("category") != "banks" and e.get("driveId") in bank_drive_ids)]
    for entry in lectures:
        entry.pop("_stem", None)
    for s_ in subjects.values():
        s_["lectures"] = 0
        s_["ready"] = 0
    for entry in lectures:
        meta = SUBJECT_META.get(entry["subject"], {"code": "GEN", "accent": "#8175E8"})
        s_ = subjects.setdefault(entry["subject"], {"name": entry["subject"], "code": meta["code"], "accent": meta["accent"], "lectures": 0, "ready": 0})
        s_["lectures"] += 1
        s_["ready"] += 1 if entry["ready"] else 0

    payload = {
        "generatedAt": "2026-12-16",
        "source": "Ahmed's semester-3 lecture PDFs in Google Drive. Derived study material only; the PDFs stay in Drive.",
        "subjects": list(subjects.values()),
        "lectures": lectures,
    }
    # Shipped as an ES module so the app stays build-free in the browser.
    sys.stdout.write("export default " + json.dumps(payload, ensure_ascii=False, indent=1) + ";\n")


if __name__ == "__main__":
    main()
