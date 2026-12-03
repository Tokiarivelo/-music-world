from music_world.analysis.domain.lyrics import LyricLine, align_to_reference


def test_original_text_is_retimed_on_the_cover() -> None:
    reference = [LyricLine(0, 4, "hello darkness my old friend"), LyricLine(4, 8, "I've come to talk with you again")]
    heard = [LyricLine(10, 14, "hello darkness my old friend"), LyricLine(15, 20, "i come to talk with you again")]
    out = align_to_reference(reference, heard)
    assert out is not None
    assert [line.text for line in out.lines] == [line.text for line in reference]
    assert out.lines[0].start == 10 and out.lines[1].start >= 15


def test_unheard_line_is_spread_and_extra_sung_line_kept() -> None:
    reference = [
        LyricLine(0, 1, "one two three four"),
        LyricLine(1, 2, "never sung here"),
        LyricLine(2, 3, "five six seven eight"),
    ]
    heard = [
        LyricLine(0, 4, "one two three four"),
        LyricLine(10, 14, "five six seven eight"),
        LyricLine(20, 24, "yeah yeah oh baby"),
    ]
    out = align_to_reference(reference, heard)
    assert out is not None
    assert out.lines[1].text == "never sung here" and 4 <= out.lines[1].start <= 10
    assert out.extra == 1 and out.lines[-1].text == "yeah yeah oh baby"


def test_another_song_is_refused() -> None:
    other = [LyricLine(0, 2, "one two three four")]
    assert align_to_reference([LyricLine(0, 2, "alpha beta gamma delta")], other) is None
