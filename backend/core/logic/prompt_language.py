"""Check that instructions for a local image or video model are in English.

The studio does not translate. The agent or the director writes the instructions in English, and
this check stops a prompt in another language before a model starts.
"""

import re
from collections.abc import Iterable
from unicodedata import name as unicode_name

from wordfreq import zipf_frequency

_NAME = re.compile(r"<name>(.*?)</name>", re.DOTALL)
# Words that belong to the film keep their own language: quoted text and H3 dialogue.
_FILM_TEXT = re.compile(r'"[^"\n]+"|“[^”\n]+”|«[^»\n]+»|<d>.*?</d>', re.DOTALL)
_LATIN_LANGUAGES = (
    "ca", "cs", "da", "de", "es", "fi", "fil", "fr", "hu", "id", "is", "it", "lt", "lv", "ms",
    "nb", "nl", "pl", "pt", "ro", "sh", "sk", "sl", "sv", "tr", "vi",
)


class PromptLanguageError(ValueError):
    """Instructions for a local model are not in English. `fragment` holds the first such words."""

    def __init__(self, fragment: str):
        super().__init__("Instructions for a local model must be in English.")
        self.fragment = fragment


def _is_foreign(word: str) -> bool:
    """Tell whether a word is at least ten times more common in another language than in English."""
    english = zipf_frequency(word, "en")
    return any(zipf_frequency(word, language) >= english + 1 for language in _LATIN_LANGUAGES)


def _foreign_fragment(text: str) -> str | None:
    for clause in re.split(r"[^\w\s'’-]+", text):
        if any("LATIN" not in unicode_name(character, "") for character in clause if character.isalpha()):
            return clause.strip()
        # English borrows single words, so only two foreign words in a row count.
        words = re.findall(r"[^\W\d_]+(?:['’][^\W\d_]+)?", clause)
        # A capital inside a phrase marks a name.
        foreign = [
            not (index and word[0].isupper()) and _is_foreign(word.lower())
            for index, word in enumerate(words)
        ]
        if any(first and second for first, second in zip(foreign, foreign[1:])):
            return clause.strip()
    return None


def strip_name_marks(text: str) -> str:
    """Remove the <name> marks, which are only for the language check."""
    return _NAME.sub(lambda match: match[1], text)


def english_prompt(text: str, names: Iterable[str] = ()) -> str:
    """Return the text for a local model, or refuse it when its instructions are not in English.

    Known names, names marked <name>...</name>, quoted words and H3 dialogue keep their language.
    The name marks are for this check only, so they are removed from the returned text.
    """
    instructions = _FILM_TEXT.sub(" , ", _NAME.sub(" , ", text))
    for name in sorted(filter(None, names), key=len, reverse=True):
        instructions = re.sub(rf"(?<!\w){re.escape(name)}(?!\w)", " , ", instructions)
    fragment = _foreign_fragment(instructions)
    if fragment:
        raise PromptLanguageError(fragment)
    return strip_name_marks(text)
