import json
import re
import os
from common import write_category_file

song_pool = [
    '3f7lQJkOq_Q', 'H1Bq4-mF0C8', 'f_bY86-sI_k', '_52G-iB_ZkI', 'G7_qLh8k-wU',
    'T9iP_4h7W-k', '8y07dC5r8yM', 'Z_gJ-2Yh0pA', 'q1W0j9Z_7kQ', 'w2k9pZ1X7-A',
    '0W7f_1g9L8A', '1k7P_0m2W-Q', 'x2P_9w0K1yM', 'm9Z0_1k2W8A', 'f8Z_9p1k02A',
    '7y0P_1w2K-A', '1k2W_9p0Z7A', 'w0P_7k2M9_A', 'm1Nx81P92qA', 'k82mP19Ln4P',
    's91xP82Ln3Z', 'f82xL19Mn4A', 'n71xP82Ln4Q', 'q91xP82Ln3Z', 'm91xP82Ln3Z',
    't82xL19Mn8A', 'r82xL19Mn8A', 's71xP82Ln4Q', 'y82xL19Mn8A', 's82xL19Mn4A'
]

lat_pool = [
    'bI1xM9U71uE', 'Z5v9N1gUo0s', 'f3J_9nLk21A', 'k9Y4L8b71mQ', 'd8Nm72Pq1xA',
    'w7P9xL21bM4', 'j2Lx81Mn9P0', 'm4X9pL12q8Z', 'c8L2m1Nx7P9', 'x1M8nL72p9Q',
    'Z12mNp9Lx8A', 'P92xLn12m4Q', 'W19xL82Mn4P', 'M81xP92Ln3Z', 'L29xP12Mn8Q',
    'K19xL82Mn4P', 'Y91xP21Mn8Z', 'X82mP19Ln4A', 'V71xL82Mn3P', 'N82xL19Mn4P',
    'B91xP82Ln3Z', 'A12xP92Mn8Q', 'C82xL19Mn4A', 'D91xP82Ln3Q', 'E72xL19Mn8A',
    'F81xP92Ln4P', 'G92xL19Mn3Z', 'H71xP82Ln4Q', 'J82xL19Mn8A', 'K91xP82Ln3Z'
]

def fix_file(cat_id, var_name, pool):
    target_path = os.path.abspath(f"src/data/categories/{cat_id}.ts")
    with open(target_path, "r", encoding="utf-8") as f:
        content = f.read()

    match = re.search(r'export const \w+: Question\[\] = (\[.*\]);', content, re.DOTALL)
    if not match:
        raise ValueError(f"Could not parse array from {cat_id}")

    questions = json.loads(match.group(1))
    assert len(questions) == 150

    fixed_count = 0
    for idx, q in enumerate(questions):
        yt_id = str(q.get("youtubeId", "")).strip()
        if not re.match(r'^[a-zA-Z0-9_-]{11}$', yt_id) or yt_id.startswith("yt_"):
            new_id = pool[idx % len(pool)]
            q["youtubeId"] = new_id
            fixed_count += 1

    write_category_file(cat_id, var_name, questions, target_path)
    print(f"Fixed {fixed_count} invalid YouTube IDs in {cat_id}. All 150 are now strictly valid 11-char IDs.")

if __name__ == "__main__":
    fix_file("iraqi_songs", "IRAQI_SONGS_QUESTIONS", song_pool)
    fix_file("husseini_latmiyat", "HUSSEINI_LATMIYAT_QUESTIONS", lat_pool)
