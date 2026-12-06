import subprocess
import shutil
import os

class StateCheckpointEngine:
    """
    Manages automated state snapshots and emergency rollbacks for YYIC.
    """
    @staticmethod
    def create_checkpoint(checkpoint_name: str) -> str:
        try:
            res = subprocess.run(f"git stash create", shell=True, capture_output=True, text=True)
            commit_hash = res.stdout.strip()
            return commit_hash if commit_hash else "CLEAN_TREE"
        except Exception as e:
            return f"CHECKPOINT_ERROR: {str(e)}"

    @staticmethod
    def rollback_to_clean():
        subprocess.run("git checkout .", shell=True)
        return "Repository restored to clean state."
