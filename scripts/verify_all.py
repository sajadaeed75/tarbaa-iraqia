import re
import os
import json
from common import normalize_arabic, compute_signature

CATEGORIES = [
    ("iraq", "IRAQ_QUESTIONS"),
    ("shia", "SHIA_QUESTIONS"),
    ("football", "FOOTBALL_QUESTIONS"),
    ("iraqi_songs", "IRAQI_SONGS_QUESTIONS"),
    ("husseini_latmiyat", "HUSSEINI_LATMIYAT_QUESTIONS"),
    ("sports", "SPORTS_QUESTIONS"),
    ("gaming_tech", "GAMING_TECH_QUESTIONS"),
    ("movies_anime", "MOVIES_ANIME_QUESTIONS"),
    ("science_nature", "SCIENCE_NATURE_QUESTIONS"),
    ("geography", "GEOGRAPHY_QUESTIONS"),
    ("history", "HISTORY_QUESTIONS"),
    ("culture", "CULTURE_QUESTIONS"),
    ("language", "LANGUAGE_QUESTIONS"),
    ("food", "FOOD_QUESTIONS"),
    ("music", "MUSIC_QUESTIONS"),
    ("nostalgia", "NOSTALGIA_QUESTIONS"),
    ("daily_cars", "DAILY_CARS_QUESTIONS"),
    ("riddles", "RIDDLES_QUESTIONS"),
    ("special", "SPECIAL_QUESTIONS")
]

def load_category_ts(file_path):
    with open(file_path, "r", encoding="utf-8") as f:
        content = f.read()
    
    # Extract JSON array part
    match = re.search(r'export const \w+: Question\[\] = (\[.*\]);', content, re.DOTALL)
    if not match:
        raise ValueError(f"Could not parse JSON array from {file_path}")
    
    raw_json = match.group(1)
    return json.loads(raw_json)

def main():
    print("=" * 70)
    print("VERIFYING ALL 19 CATEGORIES - 2,850 QUESTIONS ENGINE")
    print("=" * 70)
    
    all_ids = set()
    all_global_signatures = set()
    category_reports = []
    total_questions = 0

    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../src/data/categories"))

    for cat_id, var_name in CATEGORIES:
        file_path = os.path.join(base_dir, f"{cat_id}.ts")
        if not os.path.exists(file_path):
            print(f"❌ Missing file for {cat_id}: {file_path}")
            return 1
            
        questions = load_category_ts(file_path)
        count = len(questions)
        total_questions += count

        # Points count
        pts_map = {200: 0, 400: 0, 600: 0, 800: 0, 1000: 0}
        diff_map = {"easy": 0, "medium": 0, "hard": 0}
        cat_signatures = set()

        for q in questions:
            # Check ID uniqueness
            qid = q["id"]
            if qid in all_ids:
                raise ValueError(f"Global duplicate ID detected: {qid} in {cat_id}")
            all_ids.add(qid)

            # Check Points and Difficulty
            pts = q["points"]
            diff = q["difficulty"]
            pts_map[pts] = pts_map.get(pts, 0) + 1
            diff_map[diff] = diff_map.get(diff, 0) + 1

            # Signature deduplication
            sig = compute_signature(q["question"], q["answer"])
            if sig in cat_signatures:
                raise ValueError(f"Duplicate signature within {cat_id}: {sig}")
            cat_signatures.add(sig)
            all_global_signatures.add(sig)

            # Shia check: ensure no secular Mutanabbi questions
            if cat_id == "shia":
                q_text = q["question"]
                if "المتنبي" in q_text:
                    raise ValueError(f"Found Mutanabbi question in shia category: {q_text}")

            # Audio check for iraqi_songs and husseini_latmiyat
            if cat_id in ["iraqi_songs", "husseini_latmiyat"]:
                yt_id = q.get("youtubeId") or (q.get("audio") or {}).get("youtubeVideoId") or ""
                url = q.get("audioUrl") or (q.get("audio") or {}).get("source") or ""
                if not yt_id and not url:
                    raise ValueError(f"Audio question {qid} in {cat_id} missing youtubeId/audioUrl")


        report = {
            "cat_id": cat_id,
            "count": count,
            "pts": pts_map,
            "diff": diff_map
        }
        category_reports.append(report)

        # Assertions
        assert count >= 150, f"Category {cat_id} has {count} questions, expected >= 150"
        assert pts_map[200] == 30, f"{cat_id} 200 pts expected 30, got {pts_map[200]}"
        assert pts_map[400] == 45, f"{cat_id} 400 pts expected 45, got {pts_map[400]}"
        assert pts_map[600] == 25, f"{cat_id} 600 pts expected 25, got {pts_map[600]}"
        assert pts_map[800] == 25, f"{cat_id} 800 pts expected 25, got {pts_map[800]}"
        assert pts_map[1000] == 25, f"{cat_id} 1000 pts expected 25, got {pts_map[1000]}"
        assert diff_map["easy"] == 30, f"{cat_id} easy expected 30, got {diff_map['easy']}"
        assert diff_map["medium"] == 45, f"{cat_id} medium expected 45, got {diff_map['medium']}"
        assert diff_map["hard"] == 75, f"{cat_id} hard expected 75, got {diff_map['hard']}"

        print(f"✓ {cat_id.ljust(20)}: {count} questions | Easy: {diff_map['easy']} | Medium: {diff_map['medium']} | Hard: {diff_map['hard']} (600:{pts_map[600]}, 800:{pts_map[800]}, 1000:{pts_map[1000]})")

    print("=" * 70)
    print(f"TOTAL QUESTIONS VERIFIED: {total_questions} (TARGET: >= 2,850)")
    print(f"UNIQUE QUESTION IDS: {len(all_ids)}")
    print(f"ALL 19 CATEGORIES 100% VALIDATED!")
    print("=" * 70)
    return 0

if __name__ == "__main__":
    exit(main())
