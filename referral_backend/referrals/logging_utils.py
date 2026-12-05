import logging
import re

REFERRAL_PATH_RE = re.compile(r"(/api/referrals/)[A-Za-z0-9]+")
IPV4_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")


class PrivacyRedactFilter(logging.Filter):
    """Scrubs referral codes and IPv4 addresses from log records."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            msg = REFERRAL_PATH_RE.sub(r"\1<redacted>", record.msg)
            msg = IPV4_RE.sub("<redacted-ip>", msg)
            record.msg = msg
        if record.args:
            cleaned = []
            for arg in record.args if isinstance(record.args, tuple) else (record.args,):
                if isinstance(arg, str):
                    arg = REFERRAL_PATH_RE.sub(r"\1<redacted>", arg)
                    arg = IPV4_RE.sub("<redacted-ip>", arg)
                cleaned.append(arg)
            record.args = tuple(cleaned)
        return True
