"""Teste deployment/publier.py contre un faux serveur (un dossier local).

Aucune connexion réseau : un dépôt Git temporaire joue le rôle de GitHub et un
dossier temporaire celui du serveur alwaysdata.
"""
import importlib.util
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("publier", HERE / "publier.py")
publier = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publier)


class FakeSFTP:
    """Les opérations SFTP utilisées par publier.py, sur un dossier local."""

    def __init__(self, root):
        self.root = Path(root)

    def _p(self, path):
        return self.root / path

    def lstat(self, path):
        return os.lstat(self._p(path))

    def open(self, path, mode):
        if "x" in mode and self._p(path).exists():
            raise FileExistsError(path)
        mode = mode.replace("x", "").replace("b", "") + "b"  # SFTP est toujours binaire
        return open(self._p(path), mode)

    def chmod(self, path, mode):
        os.chmod(self._p(path), mode)

    def posix_rename(self, a, b):
        os.replace(self._p(a), self._p(b))

    def rename(self, source, dest):
        if self._p(dest).exists():
            raise FileExistsError(dest)
        self._p(source).rename(self._p(dest))

    def remove(self, path):
        os.remove(self._p(path))

    def mkdir(self, path):
        os.mkdir(self._p(path))

    def rmdir(self, path):
        os.rmdir(self._p(path))

    def listdir(self, path):
        return os.listdir(self._p(path))


def run(*args, cwd):
    return subprocess.check_output(args, cwd=cwd).decode().strip()


def write(base, files):
    for path, text in files.items():
        p = Path(base) / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)


def commit(repo, message):
    run("git", "add", "-A", cwd=repo)
    run("git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", message, cwd=repo)
    return run("git", "rev-parse", "HEAD", cwd=repo)


def tree(root):
    return {
        str(p.relative_to(root)): p.read_text()
        for p in Path(root).rglob("*")
        if p.is_file()
    }


ESSENTIAL = {path: f"{path} v1" for path in publier.ESSENTIELS}
ESSENTIAL["package.json"] = '{"dependencies": {"express": "5"}}'


def main():
    work = Path(tempfile.mkdtemp())
    old_cwd = os.getcwd()
    try:
        repo, server = work / "repo", work / "server"
        repo.mkdir()
        server.mkdir()
        run("git", "init", "-q", cwd=repo)
        write(repo, {**ESSENTIAL, "server/.env.example": "EXEMPLE=1", "dist/a.js": "a1", "dist/old/x.json": "x", "dist/old/y.json": "y"})
        v1 = commit(repo, "v1")
        write(repo, {"dist/a.js": "a2"})
        v2 = commit(repo, "v2")
        publier.ANCIENNES_VERSIONS = (v1, v2)

        # Production = v1, avec des fichiers privés et un ajout manuel qui ne doivent jamais bouger.
        os.chdir(repo)
        run("git", "checkout", "-q", v1, cwd=repo)
        for path in [*ESSENTIAL, "dist/a.js", "dist/old/x.json", "dist/old/y.json"]:
            if path != "package.json":
                (server / path).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(repo / path, server / path)
        write(server, {"myvault.env": "SECRET=1", "node_modules/m.js": "m", "dist/perso.txt": "à moi"})
        run("git", "checkout", "-q", "-", cwd=repo)

        # Nouvelle version : a.js modifié, dossier old/ retiré, un fichier ajouté dans un nouveau dossier.
        shutil.rmtree(repo / "dist/old")
        write(repo, {"dist/a.js": "a3", "dist/new/b.css": "b"})
        v3 = commit(repo, "v3")
        sftp = FakeSFTP(server)
        # La partie du moteur retiré quitte le site après le redémarrage.
        # Elle reste sur le serveur et un nouvel essai conserve l'archive.
        private_backup = work / "archives"
        private_backup.mkdir(mode=0o700)
        match_file = server / "server/.duel-match.json"
        match_file.write_text("ancienne partie")
        match_file.chmod(0o600)
        os.environ.setdefault("GITHUB_RUN_ID", "123")
        publier.archive_retired_match(sftp, str(private_backup))
        publier.archive_retired_match(sftp, str(private_backup))
        assert not match_file.exists()
        assert [p.read_text() for p in private_backup.iterdir()] == ["ancienne partie"]

        before = tree(server)

        backup = work / "backup1"
        backup.mkdir()
        manifest = publier.prepare(sftp, backup, head=v3)
        assert manifest["conflicts"] == [], manifest
        assert set(manifest["files"]) == {"dist/a.js", "dist/old/x.json", "dist/old/y.json", "dist/new/b.css"}
        assert tree(server) == before, "prepare ne doit rien modifier"
        publier.install(sftp, manifest, backup, "t1")
        after = tree(server)
        assert after["dist/a.js"] == "a3" and after["dist/new/b.css"] == "b"
        assert not (server / "dist/old").exists(), "dossier vidé retiré"
        assert after[".myvault-version"] == v3 + "\n"
        assert "server/.env.example" not in after, "fichier caché jamais publié"
        for private in ("myvault.env", "node_modules/m.js", "dist/perso.txt", "dist/index.html"):
            assert after[private] == before[private], private

        # Retour arrière : exactement l'état d'avant.
        publier.install(sftp, manifest, backup, "t2", rollback=True)
        assert tree(server) == before, "la restauration doit tout remettre"

        # Republier puis publier une version suivante : la version en ligne est lue sur le serveur.
        publier.install(sftp, manifest, backup, "t3")
        write(repo, {"dist/a.js": "a4"})
        v4 = commit(repo, "v4")
        backup2 = work / "backup2"
        backup2.mkdir()
        m2 = publier.prepare(sftp, backup2, head=v4)
        assert m2["previous_marker"] == v3 and list(m2["files"]) == ["dist/a.js"], m2
        publier.install(sftp, m2, backup2, "t4")
        assert (server / "dist/a.js").read_text() == "a4"

        # Modification faite à la main sur le serveur : publication refusée, rien n'est touché.
        (server / "dist/a.js").write_text("bricolé")
        write(repo, {"dist/a.js": "a5"})
        v5 = commit(repo, "v5")
        backup3 = work / "backup3"
        backup3.mkdir()
        m3 = publier.prepare(sftp, backup3, head=v5)
        assert m3["conflicts"] == ["dist/a.js"]
        try:
            publier.install(sftp, m3, backup3, "t5")
            raise AssertionError("aurait dû refuser")
        except RuntimeError as error:
            assert "modifiés à la main" in str(error)
        assert (server / "dist/a.js").read_text() == "bricolé"
        (server / "dist/a.js").write_text("a4")

        # Fichier essentiel retiré de Git : refusé avant toute action.
        (repo / "dist/index.html").unlink()
        v6 = commit(repo, "v6")
        backup4 = work / "backup4"
        backup4.mkdir()
        try:
            publier.prepare(sftp, backup4, head=v6)
            raise AssertionError("aurait dû refuser")
        except RuntimeError as error:
            assert "essentiels" in str(error)

        # Dépendances modifiées : refusé (node_modules s'installe à la main).
        write(repo, {"dist/index.html": "i", "package.json": '{"dependencies": {"express": "6"}}'})
        v7 = commit(repo, "v7")
        backup5 = work / "backup5"
        backup5.mkdir()
        try:
            publier.prepare(sftp, backup5, head=v7)
            raise AssertionError("aurait dû refuser")
        except RuntimeError as error:
            assert "dépendances" in str(error)

        # Chemins dangereux refusés.
        for bad in ("../x", "dist/.env", "dist/../myvault.env", "server/myvault.env", "autre/x"):
            try:
                publier.safe_path(bad)
                raise AssertionError(bad)
            except ValueError:
                pass
    finally:
        os.chdir(old_cwd)
        shutil.rmtree(work)
    print("PASS: publication — envoi, suppression, nouveaux dossiers, fichiers privés intacts, retour arrière exact, version suivie, modifications manuelles et fichiers essentiels protégés.")


if __name__ == "__main__":
    main()
