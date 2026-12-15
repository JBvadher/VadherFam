from handlers.common import phone_digits
from handlers.translit import loose_key, to_latin


def test_names():
    assert to_latin("વાઢેર રમેશભાઈ કાનજીભાઈ") == "Vadher Rameshbhai Kanjibhai"
    assert to_latin("ધનશ્યામભાઈ") == "Dhanshyambhai"
    assert to_latin("રુદ્રરાજસિંહ") == "Rudrarajsinh"
    assert loose_key("Jaydeep") == loose_key("Jaidip") == "jaydip"


def test_phone_digits():
    assert phone_digits("98250 12345") == "919825012345"
    assert phone_digits("+91 98250-12345") == "919825012345"
    assert phone_digits("+1609-555-0100") == "16095550100"
    assert phone_digits("12345") is None
    assert phone_digits("+91 12345 67890") is None
