import os
import sys
from common import write_category_file

def create_bank(cat_id, var_name, title, easy_list, med_list, h600_list, h800_list, h1000_list):
    questions = []
    
    assert len(easy_list) == 30, f"{cat_id} easy must be 30, got {len(easy_list)}"
    assert len(med_list) == 45, f"{cat_id} med must be 45, got {len(med_list)}"
    assert len(h600_list) == 25, f"{cat_id} h600 must be 25, got {len(h600_list)}"
    assert len(h800_list) == 25, f"{cat_id} h800 must be 25, got {len(h800_list)}"
    assert len(h1000_list) == 25, f"{cat_id} h1000 must be 25, got {len(h1000_list)}"
    
    for idx, (ans, sub, q, exp, ref) in enumerate(easy_list, 1):
        questions.append({
            "id": f"{cat_id}-200-{idx}",
            "categoryId": cat_id,
            "subtopic": sub,
            "points": 200,
            "difficulty": "easy",
            "question": q,
            "answer": ans,
            "explanation": exp,
            "reference": ref,
            "type": "text"
        })
        
    for idx, (ans, sub, q, exp, ref) in enumerate(med_list, 1):
        questions.append({
            "id": f"{cat_id}-400-{idx}",
            "categoryId": cat_id,
            "subtopic": sub,
            "points": 400,
            "difficulty": "medium",
            "question": q,
            "answer": ans,
            "explanation": exp,
            "reference": ref,
            "type": "text"
        })
        
    for idx, (ans, sub, q, exp, ref) in enumerate(h600_list, 1):
        questions.append({
            "id": f"{cat_id}-600-{idx}",
            "categoryId": cat_id,
            "subtopic": sub,
            "points": 600,
            "difficulty": "hard",
            "question": q,
            "answer": ans,
            "explanation": exp,
            "reference": ref,
            "type": "text"
        })
        
    for idx, (ans, sub, q, exp, ref) in enumerate(h800_list, 1):
        questions.append({
            "id": f"{cat_id}-800-{idx}",
            "categoryId": cat_id,
            "subtopic": sub,
            "points": 800,
            "difficulty": "hard",
            "question": q,
            "answer": ans,
            "explanation": exp,
            "reference": ref,
            "type": "text"
        })
        
    for idx, (ans, sub, q, exp, ref) in enumerate(h1000_list, 1):
        questions.append({
            "id": f"{cat_id}-1000-{idx}",
            "categoryId": cat_id,
            "subtopic": sub,
            "points": 1000,
            "difficulty": "hard",
            "question": q,
            "answer": ans,
            "explanation": exp,
            "reference": ref,
            "type": "text"
        })
        
    target_path = os.path.join(os.path.dirname(__file__), f'../src/data/categories/{cat_id}.ts')
    write_category_file(cat_id, var_name, questions, target_path)

print("Builder helper defined")
