import warnings
import logging
import os

import subprocess
import sys
from pathlib import Path

from transformers.utils import logging as transformers_logging

def main():
    # Disable deprecation warnings in transformers package
    warnings.filterwarnings("ignore", category=UserWarning, module="transformers")
    transformers_logging.set_verbosity_error()
    os.environ["TRANSFORMERS_VERBOSITY"] = "error"
    
    
    web_app = Path(__file__).parent / "web_app.py"
    sys.exit(subprocess.call([
        "streamlit", "run", str(web_app),
        "--server.runOnSave=true",
    ] + sys.argv[1:]))
