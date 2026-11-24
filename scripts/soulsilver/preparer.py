"""Prépare le combat MyVault dans une copie de travail dédiée de pret/pokeheartgold."""
import argparse
import subprocess
from pathlib import Path

REVISION = "8946577385ef0e3b1a29f2f56c03db20fd675cb0"


def prepare(root):
    def git(*args):
        return subprocess.check_output(["git", "-C", root, *args], text=True).strip()

    if git("rev-parse", "HEAD") != REVISION or git("status", "--porcelain", "--untracked-files=no"):
        raise SystemExit(f"Utiliser une copie de travail propre de pokeheartgold à la révision {REVISION}.")

    intro = root / "src/intro_movie.c"
    code = intro.read_text().replace('#include "main.h"', '#include "main.h"\n#include "overlay_36.h"')
    for stage in ("Init", "Main", "Exit"):
        signature = f"static BOOL IntroMovie_{stage}(OverlayManager *man, int *state) {{"
        start = code.index(signature) + len(signature)
        end = code.index("\n}", start)
        body = "\n#pragma unused(man, state)\n"
        if stage == "Exit":
            body += "    RegisterMainOverlay(FS_OVERLAY_ID(OVY_36), &ov36_App_MainMenu_SelectOption_NewGame);\n"
        code = code[:start] + body + "    return TRUE;" + code[end:]

    setup = root / "src/overlay_36.c"
    game = setup.read_text().replace('#include "constants/easy_chat.h"',
                                     '#include "constants/easy_chat.h"\n#include "constants/charcode.h"')
    game = game.replace("    NewGame_InitSaveData(HEAPID_OV36, saveData);", """    u16 name[] = { CHAR_M, CHAR_y, CHAR_V, CHAR_a, CHAR_u, CHAR_l, CHAR_t, EOS };
    NewGame_InitSaveData(HEAPID_OV36, saveData);
    Save_Profile_PlayerName_Set(Save_PlayerData_GetProfile(saveData), name);""")
    game = game.replace("RegisterMainOverlay(FS_OVERLAY_ID_NONE, &gApplication_OakSpeech);",
                        "RegisterMainOverlay(FS_OVERLAY_ID(OVY_36), &ov36_App_InitGameState_AfterOakSpeech);")

    scripts = root / "files/fielddata/script/scr_seq"
    header = scripts / "scr_seq_0619_T20R0202_hdr.s"
    # Le premier script de la chambre démarre au premier tour de la boucle de terrain.
    field = header.read_bytes().replace(b"\tInitScriptEntryEnd", (
        "\tInitScriptEntry_OnFrameTable duel_condition\r\n\tInitScriptEntryEnd\r\n\r\n"
        "duel_condition:\r\n\tInitScriptGoToIfEqual VAR_TEMP_x4000, 0, 1\r\n\tInitScriptFrameTableEnd"
    ).encode())
    battle = Path(__file__).with_name("duel.s").read_bytes()
    intro.write_text(code)
    setup.write_text(game)
    header.write_bytes(field)
    (scripts / "scr_seq_0846_T20R0202.s").write_bytes(battle)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    prepare(parser.parse_args().checkout.resolve())
