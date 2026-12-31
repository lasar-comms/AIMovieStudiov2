import pytest

from core.logic.prompt_language import PromptLanguageError, english_prompt


@pytest.mark.parametrize("text", [
    "A hound runs along the beach.",
    "blur, flicker, low quality, watermark",
    "masterpiece, bokeh, 35mm, cinematic lighting",
    "Wide shot of a harbour at dusk, fog over the water, warm tungsten light.",
    "Taras runs down Khreshchatik Street, the camera follows him from the side.",
    "A man in a kimono eats ramen",
    "<sks> front view, high angle",
    'Olena says "Привіт, друже". The sign reads «ВИХІД».',
    "Dolly in",
    "",
])
def test_english_instructions_pass_unchanged(text):
    assert english_prompt(text) == text


def test_marked_names_keep_their_spelling_without_the_mark():
    text = "<name>Олена</name> walks to <name>Хрещатик</name>. No blur."
    assert english_prompt(text) == "Олена walks to Хрещатик. No blur."


@pytest.mark.parametrize("text", [
    "Камера повільно рухається вулицею.",
    "Wide shot of a harbour, туман над водою, warm light",
    "Олена opens the door.",
    'Олена каже "Привіт"',
    "La bicyclette traverse la rue.",
    "wide shot, eine alte Brücke im Nebel",
    "camera pans left, un perro duerme",
    "sin personas",
    "彼女はドアを開ける。",
])
def test_other_languages_are_refused(text):
    with pytest.raises(PromptLanguageError):
        english_prompt(text)


def test_library_names_need_no_mark():
    text = "Олена walks along Хрещатик."
    assert english_prompt(text, names=("Олена", "Хрещатик")) == text
    with pytest.raises(PromptLanguageError):
        english_prompt("Олена іде along Хрещатик.", names=("Олена", "Хрещатик"))


def test_h3_dialogue_keeps_the_film_language():
    text = "<Subject 1> (S1) says, <d>[Ukrainian] Привіт, друже</d>"
    assert english_prompt(text) == text


def test_refusal_names_the_words_to_translate():
    with pytest.raises(PromptLanguageError) as refusal:
        english_prompt("Wide shot of a harbour, туман над водою, warm light")
    assert refusal.value.fragment == "туман над водою"
