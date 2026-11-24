#include "constants/scrcmd.h"
#include "macros/script.inc"

    ScrDef duel
    ScrDef empty
    ScrDefEnd

duel:
    SetVar VAR_TEMP_x4000, 1
    LockAll
    GiveMon SPECIES_EEVEE, 5, 0, 0, 0, VAR_SPECIAL_RESULT
again:
    HealParty
    TrainerBattle TRAINER_YOUNGSTER_JOEY, 0, 0, 0
    WaitButton
    GoTo again

empty:
    End
    .balign 4, 0
