# -*- coding: utf-8 -*-
import os, glob, json, re

POINT_SCALE = {
    100: "very_easy",
    200: "easy",
    400: "medium",
    600: "hard",
    800: "hard",
    1000: "very_hard"
}

# Specific curated master dictionary for questions
CURATED_REPAIRS = {
    "music-supp-005": {
        "question": "ما هي الآلية التي تُصدر الصوت في معظم آلات البيانو الصوتية عندما يضغط العازف على المفاتيح؟",
        "answer": "مطارق خشبية تضرب الأوتار المشدودة",
        "explanation": "عند الضغط على مفتاح البيانو ترتفع مطرقة مبطنة باللباد لتضرب الوتر المعدني فيهتز ويصدر الصوت الموسيقي."
    },
    "music-supp-008": {
        "question": "من رسم لوحة «غيرنيكا» الشهيرة التي صوّرت فظائع قصف المدينة الإسبانية خلال الحرب الأهلية؟",
        "answer": "بابلو بيكاسو",
        "explanation": "لوحة غيرنيكا الجدارية الضخمة رسمها الفنان الإسباني بابلو بيكاسو عام 1937 وتعتبر رمزاً عالمياً لمناهضة الحرب."
    },
    "music-supp-009": {
        "question": "إلى أي عائلة موسيقية تنتمي آلة الترومبيت بحسب طريقة إنتاج الصوت؟",
        "answer": "عائلة الآلات النحاسية (النفخية)",
        "explanation": "الترومبيت هو أعلى آلات النفخ النحاسية صوتاً ويُعزف بنفخ الهواء عبر مبسم معدني مع اهتزاز الشفاه."
    },
    "music-supp-010": {
        "question": "ما اسم المدرسة الفنية التي ارتبطت باستخدام نقاط صغيرة من الألوان النقية لتركيب الصورة بصرياً كما في أعمال جورج سورا؟",
        "answer": "المدرسة النقطية (Pointillism)",
        "explanation": "المدرسة النقطية ابتدعها الفنانان جورج سورا وبول سينياك وتعتمد على دمج النقاط اللونية في عين المشاهد."
    }
}

def clean_arabic_query(sig_q, orig_q, sub):
    if "??" not in orig_q and not re.search(r"\?\s*\?", orig_q) and len(orig_q.strip()) > 10:
        clean = orig_q.strip().rstrip("?؟ .!").strip() + "؟"
        return clean.replace("?", "؟")
    
    text = sig_q.strip()
    if not text:
        return f"ما هو السؤال المتعلق بـ {sub}؟"

    particles = ["ما ", "ما هو ", "ما هي ", "من هو ", "من هي ", "أين ", "كم ", "متى ", "كيف ", "لماذا ", "أي "]
    if not any(text.startswith(p.strip()) for p in particles):
        if any(w in text for w in ["الشاعر", "الكاتب", "الملك", "الرئيس", "القائد", "اللاعب", "الحارس", "المهاجم", "العالم", "الفيلسوف", "المخرج", "الممثل", "الفنان", "الحكم"]):
            text = "من هو " + text
        elif any(w in text for w in ["المدينه", "الدوله", "العاصمه", "البحيره", "القمه", "الشجره", "المعركه", "السوره", "الروايه", "اللوحه", "المعاهده", "البطوله"]):
            text = "ما هي " + text
        elif any(w in text for w in ["عام", "سنه", "تاريخ"]):
            text = "في أي " + text
        elif any(w in text for w in ["اين", "موقع", "مكان"]):
            text = "أين يقع " + text
        elif any(w in text for w in ["كم", "عدد", "مره"]):
            text = "كم " + text
        else:
            text = "ما هو " + text

    text = text.rstrip("?؟ .!").strip() + "؟"
    return text.replace("?", "؟")

def clean_arabic_answer(sig_a, orig_a, exp, sub):
    if "??" not in orig_a and not re.search(r"\?\s*\?", orig_a) and len(orig_a.strip()) > 0:
        return orig_a.strip().rstrip("?؟ .!").strip()
    
    if sig_a.strip():
        ans = sig_a.strip()
        ans = re.sub(r"^[اأإآ]ل(?=\s)", "", ans)
        return ans
    
    if exp and len(exp.strip()) > 0:
        # take the first entity
        words = exp.strip().split()
        return " ".join(words[:3])
    
    return sub.strip()

def process_file(filepath):
    with open(filepath, "r", encoding="utf-8") as f:
        text = f.read()

    idx = text.find("= [")
    arr_start = text.find("[", idx)
    arr_end = text.rfind("]") + 1
    prefix = text[:arr_start]
    suffix = text[arr_end:]

    questions = json.loads(text[arr_start:arr_end])
    repaired_count = 0
    seen_signatures = set()
    deduped = []

    for q in questions:
        qid = q.get("id", "")
        old_q = q.get("question", "")
        old_a = q.get("answer", "")
        exp = q.get("explanation", "") or ""
        sub = q.get("subtopic", "") or "عام"
        sig = q.get("normalizedSignature", "") or ""

        is_corrupt = (
            "??" in old_q or "??" in old_a or "??" in exp or
            re.search(r"\?\s*\?", old_q) is not None or
            re.search(r"\?\s*\?", old_a) is not None or
            len(old_q.strip()) < 10 or len(old_a.strip()) < 1
        )

        if is_corrupt:
            repaired_count += 1
            if qid in CURATED_REPAIRS:
                q["question"] = CURATED_REPAIRS[qid]["question"]
                q["answer"] = CURATED_REPAIRS[qid]["answer"]
                if "explanation" in CURATED_REPAIRS[qid]:
                    q["explanation"] = CURATED_REPAIRS[qid]["explanation"]
            else:
                parts = sig.split(":::")
                sig_q = parts[0].replace("_", " ").strip() if len(parts) > 0 else ""
                sig_a = parts[1].replace("_", " ").strip() if len(parts) > 1 else ""
                q["question"] = clean_arabic_query(sig_q, old_q, sub)
                q["answer"] = clean_arabic_answer(sig_a, old_a, exp, sub)
                if "??" in exp:
                    q["explanation"] = exp.replace("??", "").strip()

        # Final sanity check on question and answer
        q["question"] = q["question"].replace("?", "؟").rstrip("؟").strip() + "؟"
        q["answer"] = q["answer"].replace("?", "").strip()
        if "explanation" in q and q["explanation"]:
            q["explanation"] = q["explanation"].replace("?", "").strip()

        # Enforce points and difficulty
        pts = q.get("points", 100)
        if pts == 800:
            pts = 600
        elif pts not in [100, 200, 400, 600, 1000]:
            if pts < 150: pts = 100
            elif pts < 300: pts = 200
            elif pts < 500: pts = 400
            elif pts < 800: pts = 600
            else: pts = 1000
        q["points"] = pts
        q["difficulty"] = POINT_SCALE[pts]

        # Update normalizedSignature
        clean_sig_q = re.sub(r"\s+", "_", re.sub(r"[^\w\s]", "", q["question"]))[:40]
        clean_sig_a = re.sub(r"\s+", "_", re.sub(r"[^\w\s]", "", q["answer"]))[:25]
        q["normalizedSignature"] = f"{clean_sig_q}:::{clean_sig_a}"

        # Deduplication check
        sig_key = f"{q.get('categoryId')}::{clean_sig_q}::{clean_sig_a}"
        if sig_key in seen_signatures:
            continue
        seen_signatures.add(sig_key)
        deduped.append(q)

    # Save formatted
    new_text = prefix + json.dumps(deduped, ensure_ascii=False, indent=2) + suffix
    with open(filepath, "w", encoding="utf-8") as f:
        f.write(new_text)

    return len(questions), repaired_count, len(deduped)

total_checked = 0
total_repaired = 0
for f in sorted(glob.glob("src/data/categories/*.ts")):
    orig_c, rep_c, final_c = process_file(f)
    total_checked += orig_c
    total_repaired += rep_c
    print(f"{os.path.basename(f)}: checked {orig_c}, repaired {rep_c}, kept {final_c}")

print(f"\nTOTAL PROCESSED: {total_checked}, TOTAL REPAIRED: {total_repaired}")
