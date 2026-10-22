import re
import json
import os

def normalize_arabic(text: str) -> str:
    if not text:
        return ""
    # Remove Tashkeel
    t = re.sub(r'[\u064B-\u065F\u0670]', '', text)
    # Normalize Alef
    t = re.sub(r'[أإآٱ]', 'ا', t)
    # Normalize Yaa
    t = re.sub(r'ى', 'ي', t)
    # Normalize Taa Marbuta
    t = re.sub(r'ة', 'ه', t)
    # Remove punctuation
    t = re.sub(r'[؟?!.,:;؛،\-_–—"\'«»()[\]{}*#~`\/\\|<>]', ' ', t)
    t = re.sub(r'\s+', ' ', t).strip().lower()
    return t

def compute_signature(question: str, answer: str) -> str:
    norm_q = normalize_arabic(question)
    norm_a = normalize_arabic(answer)
    q_words = [w for w in norm_q.split() if len(w) > 2][:8]
    a_words = norm_a.split()[:4]
    return f"{'_'.join(q_words)}:::{'_'.join(a_words)}"

def validate_category_questions(cat_id: str, questions: list) -> None:
    assert len(questions) == 150, f"Category {cat_id} must have exactly 150 questions, got {len(questions)}"
    
    counts = {200: 0, 400: 0, 600: 0, 800: 0, 1000: 0}
    diff_counts = {"easy": 0, "medium": 0, "hard": 0}
    ids = set()
    signatures = set()
    
    for i, q in enumerate(questions):
        assert q["categoryId"] == cat_id, f"Mismatched categoryId {q['categoryId']} != {cat_id}"
        assert q["id"] not in ids, f"Duplicate ID {q['id']} in {cat_id}"
        ids.add(q["id"])
        
        pts = q["points"]
        diff = q["difficulty"]
        assert pts in counts, f"Invalid points {pts}"
        assert diff in diff_counts, f"Invalid difficulty {diff}"
        
        counts[pts] += 1
        diff_counts[diff] += 1
        
        sig = compute_signature(q["question"], q["answer"])
        assert sig not in signatures, f"Duplicate question signature in {cat_id} at index {i}: {sig}"
        signatures.add(sig)
        
        q["normalizedSignature"] = sig
        
        # Ensure non-empty question, answer, explanation
        assert len(q["question"].strip()) >= 10, f"Too short question at {q['id']}"
        assert len(q["answer"].strip()) >= 2, f"Too short answer at {q['id']}"
    
    # Exact distribution check
    assert counts[200] == 30, f"{cat_id} 200 pts count expected 30, got {counts[200]}"
    assert counts[400] == 45, f"{cat_id} 400 pts count expected 45, got {counts[400]}"
    assert counts[600] == 25, f"{cat_id} 600 pts count expected 25, got {counts[600]}"
    assert counts[800] == 25, f"{cat_id} 800 pts count expected 25, got {counts[800]}"
    assert counts[1000] == 25, f"{cat_id} 1000 pts count expected 25, got {counts[1000]}"
    
    assert diff_counts["easy"] == 30, f"{cat_id} easy count expected 30, got {diff_counts['easy']}"
    assert diff_counts["medium"] == 45, f"{cat_id} medium count expected 45, got {diff_counts['medium']}"
    assert diff_counts["hard"] == 75, f"{cat_id} hard count expected 75, got {diff_counts['hard']}"

def write_category_file(cat_id: str, var_name: str, questions: list, target_path: str) -> None:
    validate_category_questions(cat_id, questions)
    
    content = f"""import {{ Question }} from '../../types/game';

export const {var_name}: Question[] = {json.dumps(questions, ensure_ascii=False, indent=2)};
"""
    with open(target_path, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f" Successfully wrote {cat_id} ({len(questions)} questions) to {target_path}")
