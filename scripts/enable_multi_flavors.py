"""Habilita modo_selecao ('multi_unit' / 'combo' / 'single') nas variacoes existentes do catalogo local.

Regra segura:
- Grupos com max > 1 (ex.: Combos) -> 'combo' (permite repetir sabor dentro do limite max)
- Grupos de sabores com >= 2 opcoes ativas em produtos que nao sao acessorios/coil/aluminio -> 'multi_unit'
- Demais grupos -> 'single'
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from sqlalchemy import select  # noqa: E402
from sqlalchemy.orm.attributes import flag_modified  # noqa: E402
from src.config.database import AsyncSessionLocal  # noqa: E402
from src.models import Produto  # noqa: E402

SINGLE_KEYWORDS = ("coil", "refil", "aluminio", "alumínio", "carregador", "cabo", "bateria", "seda")


async def main() -> None:
    updated_count = 0
    async with AsyncSessionLocal() as db:
        produtos = (await db.execute(select(Produto).where(Produto.variacoes.isnot(None)))).scalars().all()
        for prod in produtos:
            groups = prod.variacoes
            if not isinstance(groups, list) or not groups:
                continue

            name_lower = (prod.nome or "").lower()
            is_single_product = any(kw in name_lower for kw in SINGLE_KEYWORDS)
            changed = False
            new_groups = []

            for grp in groups:
                if not isinstance(grp, dict):
                    new_groups.append(grp)
                    continue

                grp_copy = dict(grp)
                active_opts = [o for o in (grp_copy.get("opcoes") or []) if isinstance(o, dict) and o.get("ativo", True)]
                max_val = int(grp_copy.get("max") or 1)

                if max_val > 1:
                    target_mode = "combo"
                elif not is_single_product and len(active_opts) >= 2:
                    target_mode = "multi_unit"
                else:
                    target_mode = "single"

                if grp_copy.get("modo_selecao") != target_mode:
                    grp_copy["modo_selecao"] = target_mode
                    changed = True

                new_groups.append(grp_copy)

            if changed:
                prod.variacoes = new_groups
                flag_modified(prod, "variacoes")
                updated_count += 1
                modes = [g.get("modo_selecao") for g in new_groups if isinstance(g, dict)]
                print(f"[OK] {prod.nome} -> {modes}")

        await db.commit()
    print(f"Total de produtos atualizados: {updated_count}")


if __name__ == "__main__":
    asyncio.run(main())
