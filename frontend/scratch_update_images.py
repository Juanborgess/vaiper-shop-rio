import json

with open(r"c:\Users\juanb\Downloads\Vaiper Shop Rio\frontend\src\data\products.json", "r", encoding="utf-8") as f:
    data = json.load(f)

for p in data:
    if p["categoria"] == "Combos":
        name = p["nome"]
        img = ""
        if "V-300" in name:
            img = "LANÇAMENTO_COMBO_IGNITE_V -300.png"
        elif "V-250" in name:
            img = "LANÇAMENTO_COMBO_IGNITE V-250.png"
        elif "FROZEN" in name:
            img = "COMBO_IGNITE_FROZEN_V-2000.png"
        elif "155" in name:
            img = "LANÇAMENTO_COMBO_IGNITE_V-155.png"
        elif "V80" in name:
            img = "LANÇAMENTO_COMBO_IGNITE_V80_ULTRA_SLIM.png"
        elif "55 ULTRA" in name:
            img = "COMBO_IGNITE_V-55 ULTRA.png"
        elif "TURBC" in name or "TURBO" in name:
            img = "COMBO_ELFBAR_TURBO_BC.png"
        elif "GH" in name:
            img = "COMBO_ELFBAR_GH.png"
        elif "TE" in name:
            img = "COMBO_ELFBAR_TE.png"
        elif "DUKE" in name:
            img = "COMBO_ELFBAR_DUKE.png"
        elif "ICE KING" in name:
            img = "COMBO_ELFBAR_ICE_KING.png"
            
        if img:
            p["imagem"] = "/images/" + img

with open(r"c:\Users\juanb\Downloads\Vaiper Shop Rio\frontend\src\data\products.json", "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)

print("Images updated successfully.")
