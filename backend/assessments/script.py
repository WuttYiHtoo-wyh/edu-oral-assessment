"""The assessor's fixed lines. Served to the app (GET /api/current/) so the
text spoken and the text cached as audio are always identical."""

WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
         'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen',
         'nineteen', 'twenty', 'thirty']


def say(n: int) -> str:
    return WORDS[n] if 0 <= n < 21 else ('thirty' if n == 30 else str(n))


def assessor_script(assessment) -> dict:
    n = assessment.question_count
    minutes = assessment.answer_seconds // 60
    seconds_rest = assessment.answer_seconds % 60
    answer_time = f'{say(minutes)} minute{"" if minutes == 1 else "s"}' if not seconds_rest else f'{assessment.answer_seconds} seconds'
    return {
        'intro': [
            'Hello, and welcome. I will be your assessor today.',
            f'I will ask you {say(n)} questions about this module, one at a time. You will have '
            f'{say(assessment.thinking_seconds)} seconds to think before each answer, and up to {answer_time} to respond.',
            'Sometimes I may ask a short follow-up question. That is completely normal, and it is not a sign that your answer was wrong.',
            'Before we begin, let us try a practice question. It will not be marked.',
        ],
        'practiceQuestion': 'To get comfortable, tell me briefly what you enjoyed most about this module.',
        'begin': 'Let’s begin. Here is question one.',
        # Index i is spoken before question i + 1 (index 0 unused).
        'nextQuestion': [''] + [f'Thank you. Let’s move on to question {say(i + 1)}.' for i in range(1, n)],
        'welcomeBack': [f'Welcome back. Let’s continue with question {say(i + 1)}.' for i in range(n)],
        'interrupted': [
            f'Welcome back. Your answer to question {say(i + 1)} was interrupted, so it will be noted for your '
            'educator. You can continue your answer with the time that is left.'
            for i in range(n)
        ],
        'closing': 'Thank you. That is the end of the assessment. I will now review your answers and prepare your feedback.',
        'speakerTest': 'Hello. If you can hear me clearly, your speakers are working.',
    }


def script_lines(assessment) -> list[str]:
    s = assessor_script(assessment)
    lines = [*s['intro'], s['practiceQuestion'], s['begin'], *s['nextQuestion'], *s['welcomeBack'],
             *s['interrupted'], s['closing'], s['speakerTest']]
    return [line for line in lines if line]
