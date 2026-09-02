import json
import uuid
import os

with open(r"c:\Users\juanb\Downloads\Vaiper Shop Rio\produtos.json", "r", encoding="utf-8") as f:
    data = json.load(f)

for idx, p in enumerate(data):
    p["id"] = str(uuid.uuid4())
    img_text = p["nome"][:10].replace(" ", "+")
    p["imagem"] = f"https://placehold.co/400x500/1E1E1E/00E5FF?text={img_text}"
    p["badge"] = "Lançamento" if idx % 5 == 0 else ("Top" if idx % 7 == 0 else "")

os.makedirs(r"c:\Users\juanb\Downloads\Vaiper Shop Rio\frontend\src\data", exist_ok=True)
with open(r"c:\Users\juanb\Downloads\Vaiper Shop Rio\frontend\src\data\products.json", "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)

print("Products parsed and saved.")
