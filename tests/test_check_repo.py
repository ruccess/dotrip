from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from scripts.check_repo import OTTER_ARTWORK_HASHES

CHECK_REPO = Path(__file__).resolve().parents[1] / "scripts" / "check_repo.py"
APP_TEST_COMMAND = "node --test --test-reporter spec app/tests/*.test.js\n"


class CheckRepoTest(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary_directory.cleanup)
        self.repository = Path(self.temporary_directory.name)
        subprocess.run(
            ["git", "init", "--quiet", str(self.repository)],
            check=True,
            capture_output=True,
            text=True,
        )
        source_root = CHECK_REPO.parents[1]
        for relative_path in OTTER_ARTWORK_HASHES:
            target = self.repository / relative_path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source_root / relative_path, target)
        subprocess.run(
            ["git", "add", "--", "assets/otter"],
            cwd=self.repository,
            check=True,
            capture_output=True,
            text=True,
        )

    def write_tracked(self, relative_path: str, contents: str = "") -> None:
        path = self.repository / relative_path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(contents, encoding="utf-8")
        subprocess.run(
            ["git", "add", "--", relative_path],
            cwd=self.repository,
            check=True,
            capture_output=True,
            text=True,
        )

    def add_required_documents(self) -> None:
        for relative_path in ("AGENTS.md", "CONTEXT.md", "README.md"):
            self.write_tracked(relative_path, f"# {relative_path}\n")

    def run_checker(self) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, str(CHECK_REPO)],
            cwd=self.repository,
            capture_output=True,
            text=True,
            check=False,
        )

    def write_app_sources(self, package: str = '{"type": "module"}\n') -> None:
        self.write_tracked("app/package.json", package)
        self.write_tracked("app/index.html", "<!doctype html>\n")
        self.write_tracked("app/js/main.js", "export {}\n")
        self.write_tracked("app/styles.css", "body{}\n")
        self.write_tracked("app/tests/flow.test.js", "import test from 'node:test'\n")

    def test_allows_documents_and_approved_artwork(self) -> None:
        self.add_required_documents()

        result = self.run_checker()

        self.assertEqual(result.returncode, 0, result.stdout)

    def test_rejects_repository_missing_a_required_document(self) -> None:
        self.write_tracked("AGENTS.md", "# Instructions\n")
        self.write_tracked("README.md", "# Project\n")

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("CONTEXT.md", result.stdout)

    def test_rejects_replaced_otter_artwork(self) -> None:
        self.add_required_documents()
        self.write_tracked("assets/otter/icons/coffee.png", "changed")

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("승인한 수달이 이미지와 다릅니다", result.stdout)

    def test_rejects_incomplete_otter_artwork_set(self) -> None:
        self.add_required_documents()
        (self.repository / "assets/otter/poses/walk.png").unlink()

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("수달이 이미지 파일이 없습니다", result.stdout)

    def test_rejects_untracked_artwork_even_if_files_remain_on_disk(self) -> None:
        self.add_required_documents()
        subprocess.run(
            ["git", "rm", "--quiet", "--cached", "-r", "--", "assets/otter"],
            cwd=self.repository,
            check=True,
        )

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("수달이 이미지 파일이 없습니다", result.stdout)

    def test_rejects_unapproved_otter_image(self) -> None:
        self.add_required_documents()
        self.write_tracked("assets/otter/poses/draft.png")

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("지원되지 않는 추적 파일", result.stdout)

    def test_rejects_app_sources_without_node_tests(self) -> None:
        self.add_required_documents()
        self.write_app_sources()
        self.write_tracked("scripts/verify.sh", f"#!/bin/sh\n# {APP_TEST_COMMAND}")

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("node --test app/tests", result.stdout)

    def test_rejects_app_package_that_is_not_a_module(self) -> None:
        self.add_required_documents()
        self.write_app_sources('{"type": "commonjs"}\n')
        self.write_tracked("scripts/verify.sh", f"#!/bin/sh\n{APP_TEST_COMMAND}")

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("type을 module", result.stdout)

    def test_rejects_javascript_that_node_test_would_not_run(self) -> None:
        self.add_required_documents()
        self.write_app_sources()
        self.write_tracked("scripts/verify.sh", f"#!/bin/sh\n{APP_TEST_COMMAND}")
        self.write_tracked("app/tests/support.js", "export {}\n")

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("app/tests/support.js", result.stdout)

    def test_rejects_swapped_approved_otter_files(self) -> None:
        self.add_required_documents()
        source = self.repository / "assets/otter/poses/walk.png"
        target = self.repository / "assets/otter/icons/coffee.png"
        target.write_bytes(source.read_bytes())
        subprocess.run(
            ["git", "add", "--", "assets/otter/icons/coffee.png"],
            cwd=self.repository,
            check=True,
            capture_output=True,
            text=True,
        )

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("assets/otter/icons/coffee.png", result.stdout)
        self.assertIn("승인한 수달이 이미지와 다릅니다", result.stdout)

    def test_rejects_font_file_outside_the_font_directory(self) -> None:
        self.add_required_documents()
        self.write_app_sources()
        self.write_tracked("scripts/verify.sh", f"#!/bin/sh\n{APP_TEST_COMMAND}")
        self.write_tracked("app/theme.woff2", "not-a-font")

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("app/theme.woff2", result.stdout)

    def test_rejects_unregistered_file_inside_the_app(self) -> None:
        self.add_required_documents()
        self.write_app_sources()
        self.write_tracked("scripts/verify.sh", f"#!/bin/sh\n{APP_TEST_COMMAND}")
        self.write_tracked("app/notes.txt", "unchecked\n")

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("app/notes.txt", result.stdout)
        self.assertIn("실제 검증", result.stdout)

    def test_allows_app_sources_when_node_tests_are_registered(self) -> None:
        self.add_required_documents()
        self.write_app_sources()
        self.write_tracked("scripts/verify.sh", f"#!/bin/sh\n{APP_TEST_COMMAND}")

        result = self.run_checker()

        self.assertEqual(result.returncode, 0, result.stdout)

    def test_this_repository_registers_app_tests(self) -> None:
        repository = CHECK_REPO.parents[1]
        verify = (repository / "scripts" / "verify.sh").read_text(encoding="utf-8")
        package = json.loads(
            (repository / "app" / "package.json").read_text(encoding="utf-8")
        )

        self.assertRegex(verify, r"(?m)^node --test\b[^\n]*\bapp/tests\b")
        self.assertEqual(package.get("type"), "module")

    def test_rejects_unregistered_application_stack_file(self) -> None:
        self.add_required_documents()
        self.write_tracked("package.json", '{"scripts": {"test": "echo unchecked"}}\n')

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("package.json", result.stdout)
        self.assertIn("실제 검증", result.stdout)

    def test_rejects_broken_local_markdown_link(self) -> None:
        self.add_required_documents()
        self.write_tracked("docs/guide.md", "[설정 안내](missing.md)\n")

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("docs/guide.md", result.stdout)
        self.assertIn("missing.md", result.stdout)

    def test_rejects_broken_reference_style_link_destination(self) -> None:
        self.add_required_documents()
        self.write_tracked(
            "docs/guide.md",
            "자세한 내용은 [설정 안내][setup]를 참고하세요.\n\n[setup]: ./missing.md\n",
        )

        result = self.run_checker()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("missing.md", result.stdout)

    def test_ignores_link_syntax_inside_fenced_code_block(self) -> None:
        self.add_required_documents()
        self.write_tracked(
            "docs/markdown-example.md",
            "```markdown\n[예시](not-a-real-link.md)\n```\n",
        )

        result = self.run_checker()

        self.assertEqual(result.returncode, 0, result.stdout)

    def test_ignores_link_syntax_inside_inline_code(self) -> None:
        self.add_required_documents()
        self.write_tracked(
            "docs/markdown-example.md",
            "로컬 링크는 `[설명](path/to/file.md)`처럼 작성합니다.\n",
        )

        result = self.run_checker()

        self.assertEqual(result.returncode, 0, result.stdout)

    def test_allows_only_the_registered_infrastructure_and_document_paths(self) -> None:
        self.add_required_documents()
        self.write_tracked("docs/guide with spaces.md", "# Guide\n")
        self.write_tracked("scripts/helper.py", "print('ok')\n")
        self.write_tracked("scripts/verify.sh", "#!/bin/sh\n")
        self.write_tracked("tests/test_example.py", "# test placeholder\n")
        self.write_tracked(".github/workflows/ci.yml", "name: CI\n")
        self.write_tracked(".github/ISSUE_TEMPLATE/work-item.yml", "name: Work item\n")
        self.write_tracked(".github/pull_request_template.md", "# Checklist\n")
        self.write_tracked(".githooks/pre-push", "#!/bin/sh\n")
        self.write_tracked(".gitignore", "__pycache__/\n")
        self.write_tracked(
            "README.md",
            "[안내](docs/guide%20with%20spaces.md) [문서 폴더](docs/) "
            "[현재 절](#section) [외부](https://example.com)\n",
        )

        result = self.run_checker()

        self.assertEqual(result.returncode, 0, result.stdout)

    def test_ignores_untracked_working_tree_files(self) -> None:
        self.add_required_documents()
        (self.repository / "package.json").write_text("{}\n", encoding="utf-8")

        result = self.run_checker()

        self.assertEqual(result.returncode, 0, result.stdout)


if __name__ == "__main__":
    unittest.main()
