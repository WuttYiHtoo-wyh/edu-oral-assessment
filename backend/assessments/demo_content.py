"""Sample content for local development and demos (plan.md D20: sample data only).

QUESTIONS seeds the question bank. DEMO_RESPONSES holds the mock transcripts,
follow-up decisions and marks that stand in for OpenAI until Phase 2 Step 3
(transcription) and Phases 3–4 (follow-ups and marking).
"""

LEARNER = {'learner_id': 'LRN-204816', 'name': 'Alex Tan', 'email': 'alex.tan@example.com'}

ASSESSMENT = {
    'code': 'AIML-201',
    'title': 'Oral Assessment',
    'module': 'AI & Machine Learning Foundations',
    'assessment_type': 'Summative',
}

CRITERIA = [
    ('C1', 'Accuracy', 30, 'Facts, definitions and concepts are correct.'),
    ('C2', 'Depth of understanding', 30, 'Explains why and how, not just what.'),
    ('C3', 'Application & examples', 25, 'Applies ideas to realistic scenarios.'),
    ('C4', 'Reasoning & structure', 15, 'The explanation is logically organised.'),
]

GRADE_BANDS = [('Distinction', 85), ('Merit', 70), ('Pass', 50), ('Fail', 0)]  # placeholders (D19)

QUESTIONS = [
    {
        'code': 'AI-014',
        'subject': 'Artificial Intelligence',
        'topic': 'Learning paradigms',
        'difficulty': 'Easy',
        'text': 'Explain the difference between supervised, unsupervised and reinforcement learning, with an example of each.',
        'must_have_points': 'Supervised learning uses labelled data\nUnsupervised learning finds structure without labels\nReinforcement learning learns from rewards\nOne valid example of each',
        'good_to_have_points': 'When each approach is appropriate\nSemi-supervised learning',
        'misconceptions': 'Unsupervised learning needs labels',
        'follow_up_prompt': 'When would you choose reinforcement learning over supervised learning?',
    },
    {
        'code': 'ML-031',
        'subject': 'Machine Learning',
        'topic': 'Model evaluation',
        'difficulty': 'Medium',
        'text': 'What is overfitting, and how would you detect and reduce it?',
        'must_have_points': 'The model learns noise in the training data\nGood on training data, poor on unseen data\nDetected with a validation or test set\nReduced with regularisation, more data, simpler models or early stopping',
        'good_to_have_points': 'Cross-validation\nBias–variance trade-off',
        'misconceptions': 'More training always fixes overfitting',
        'follow_up_prompt': 'You mentioned the model does well on training data but not on new data. How would you actually detect that this is happening?',
    },
    {
        'code': 'DA-008',
        'subject': 'Data Analysis',
        'topic': 'Descriptive statistics',
        'difficulty': 'Easy',
        'text': 'Explain the difference between the mean and the median, and when you would use each.',
        'must_have_points': 'Definition of the mean\nDefinition of the median\nThe mean is affected by outliers\nUse the median for skewed data',
        'good_to_have_points': 'A concrete example such as income or house prices\nThey are equal for symmetric distributions',
        'misconceptions': 'They are always the same\nConfusing the median with the mode',
        'follow_up_prompt': 'Can you give a real dataset where the median is the better summary?',
    },
    {
        'code': 'SE-022',
        'subject': 'Software Engineering',
        'topic': 'Testing',
        'difficulty': 'Medium',
        'text': 'What is unit testing, and why is it important in software development?',
        'must_have_points': 'Tests the smallest units of code in isolation\nCatches regressions early\nSupports safe refactoring',
        'good_to_have_points': 'Mocking dependencies\nTest-driven development\nAn example of a unit test',
        'misconceptions': 'Unit tests replace all other testing',
        'follow_up_prompt': 'Can you give an example of a specific unit test you might write?',
    },
    {
        'code': 'ML-047',
        'subject': 'Machine Learning',
        'topic': 'Classification metrics',
        'difficulty': 'Hard',
        'text': 'Explain precision and recall, and describe a situation where you would prioritise one over the other.',
        'must_have_points': 'Precision: share of predicted positives that are correct\nRecall: share of actual positives found\nThe trade-off between them\nA situation that justifies prioritising one',
        'good_to_have_points': 'F1 score\nConfusion matrix\nCost of false positives versus false negatives',
        'misconceptions': 'Precision and recall are the same as accuracy',
        'follow_up_prompt': 'What happens to precision when you push recall higher?',
    },
    {
        'code': 'AI-021',
        'subject': 'Artificial Intelligence',
        'topic': 'Responsible AI',
        'difficulty': 'Medium',
        'text': 'What is algorithmic bias, and how can it be reduced when building an AI system?',
        'must_have_points': 'Systematic unfair outcomes for some groups\nOften comes from biased or unrepresentative data\nReduced by better data, testing across groups and human oversight',
        'good_to_have_points': 'Fairness metrics\nA real-world example',
        'misconceptions': 'Algorithms are neutral, so they cannot be biased',
        'follow_up_prompt': 'How would you test whether a model treats different groups fairly?',
    },
    {
        'code': 'SE-009',
        'subject': 'Software Engineering',
        'topic': 'Version control',
        'difficulty': 'Easy',
        'text': 'Why do software teams use version control systems such as Git?',
        'must_have_points': 'Tracks the history of changes\nLets several people work on the same code\nAllows going back to earlier versions',
        'good_to_have_points': 'Branching and merging\nCode review through pull requests',
        'misconceptions': 'Version control is only a backup',
        'follow_up_prompt': 'Can you describe how a team would use branches when working on a new feature?',
    },
    {
        'code': 'DA-015',
        'subject': 'Data Analysis',
        'topic': 'Data preparation',
        'difficulty': 'Medium',
        'text': 'What steps would you take to clean a dataset before analysing it?',
        'must_have_points': 'Handle missing values\nRemove or fix duplicates and errors\nCheck data types and formats\nIdentify outliers',
        'good_to_have_points': 'Documenting the cleaning steps\nStandardising categories',
        'misconceptions': 'Always delete rows with missing values',
        'follow_up_prompt': 'How would you decide what to do with missing values?',
    },
]

# Mock transcripts, follow-up decisions and marks, keyed by question code.
DEMO_RESPONSES = {
    'AI-014': {
        'answer': 'Supervised learning uses labelled data, so the model learns a mapping from inputs to known outputs, like classifying emails as spam or not spam. Unsupervised learning has no labels and looks for structure, for example clustering customers into segments. Reinforcement learning is where an agent learns by trial and error from rewards, like a program learning to play a game.',
        'follow_up': None,
        'scores': {'C1': 4, 'C2': 3, 'C3': 3, 'C4': 4},
        'good': 'Clear, correct definitions of all three paradigms, each with a valid example.',
        'missing': 'Could explain when you would choose each approach in practice.',
    },
    'ML-031': {
        'answer': 'Overfitting is when the model learns the training data too well, including the noise, so it does really well on training data but badly on new data. To reduce it you can use regularisation, get more data, or use a simpler model.',
        'follow_up': {
            'reason': 'Missing must-have point: how overfitting is detected (validation or test set).',
            'answer': 'I would split the data into training and validation sets and compare the scores. If the training accuracy keeps going up but the validation accuracy stops improving or drops, that is a sign of overfitting. Cross-validation also helps to check this more reliably.',
        },
        'scores': {'C1': 3, 'C2': 3, 'C3': 3, 'C4': 3},
        'good': 'Correct definition and good remedies. The follow-up answer clearly explained detection using a validation set.',
        'missing': 'Early stopping and the bias–variance trade-off were not mentioned.',
    },
    'DA-008': {
        'answer': 'The mean is the average, you add everything and divide by the count. The median is the middle value when you sort the data. The mean is affected by outliers but the median is not, so for skewed data like salaries or house prices the median is usually a better summary.',
        'follow_up': None,
        'scores': {'C1': 3, 'C2': 3, 'C3': 4, 'C4': 3},
        'good': 'Accurate definitions and an excellent real-world example of skewed data.',
        'missing': 'Could mention that the two are equal for symmetric distributions.',
    },
    'SE-022': {
        'answer': 'Unit testing means testing small pieces of code, like individual functions, on their own. It is important because it catches bugs early and gives you confidence when you change code later.',
        'follow_up': {
            'reason': 'An example was expected but none was given.',
            'answer': 'For a function that calculates a discount, I would write a test that passes in a price of 100 and a 10 percent discount and checks that the result is 90. I would also test edge cases like a zero price or a negative discount.',
        },
        'scores': {'C1': 3, 'C2': 2, 'C3': 3, 'C4': 3},
        'good': 'Correct definition and a concrete, well-chosen example including edge cases.',
        'missing': 'Did not explain isolation from dependencies (for example mocking) or how unit tests support refactoring.',
    },
    'ML-047': {
        'answer': 'Precision is how many of the predicted positives are actually positive, and recall is how many of the actual positives the model found. In medical screening I think recall is more important because you do not want to miss sick patients.',
        'follow_up': None,
        'scores': {'C1': 2, 'C2': 2, 'C3': 2, 'C4': 3},
        'good': 'Definitions are broadly correct and the medical example is appropriate.',
        'missing': 'The trade-off between precision and recall and the cost of false positives were not explained.',
    },
    'AI-021': {
        'answer': 'Algorithmic bias is when an AI system gives unfair results for certain groups of people, usually because the training data was not representative. You can reduce it by collecting more balanced data and testing the model on different groups before deploying it.',
        'follow_up': None,
        'scores': {'C1': 3, 'C2': 3, 'C3': 2, 'C4': 3},
        'good': 'Correct explanation of the source of bias and two sensible mitigations.',
        'missing': 'A concrete real-world example and the role of human oversight were not covered.',
    },
    'SE-009': {
        'answer': 'Teams use version control to keep track of every change to the code, so they can see who changed what and go back to an earlier version if something breaks. It also lets many people work on the same project at the same time.',
        'follow_up': {
            'reason': 'Answer covered the basics but did not explain how collaboration works in practice.',
            'answer': 'Each developer creates a new branch for their feature, works there without affecting the main branch, and then opens a pull request so others can review the code before it is merged back.',
        },
        'scores': {'C1': 4, 'C2': 3, 'C3': 3, 'C4': 3},
        'good': 'Accurate and complete. The follow-up showed a clear understanding of branching and code review.',
        'missing': 'Could mention resolving merge conflicts.',
    },
    'DA-015': {
        'answer': 'First I would look for missing values and decide whether to fill them or remove them. Then I would remove duplicate rows, check that each column has the right data type, and look for outliers that might be errors.',
        'follow_up': None,
        'scores': {'C1': 3, 'C2': 2, 'C3': 3, 'C4': 4},
        'good': 'A well-structured, logical sequence of cleaning steps.',
        'missing': 'Did not explain how to decide between filling and removing missing values.',
    },
}

FALLBACK_RESPONSE = {
    'answer': '(Sample transcript) This is a placeholder answer used until real transcription is connected.',
    'follow_up': None,
    'scores': {'C1': 2, 'C2': 2, 'C3': 2, 'C4': 2},
    'good': 'Placeholder feedback.',
    'missing': 'Placeholder feedback.',
}

DEMO_SUMMARY = {
    'summary': 'You showed solid understanding across the module, with particularly strong explanations of core concepts and good real-world examples. Some answers would benefit from more depth on trade-offs and reasoning.',
    'strengths': [
        'Accurate, clearly structured definitions of core concepts.',
        'Strong real-world examples in several answers.',
        'Used the follow-up questions well to extend and improve your answers.',
    ],
    'improvements': [
        'Explain trade-offs and the cost of each choice, not just the definitions.',
        'Go beyond "what" to explain "why" a technique matters.',
        'Mention evaluation and validation techniques proactively.',
    ],
    'next_steps': [
        'Practise explaining trade-offs (for example precision versus recall) with a concrete example.',
        'Review how testing and validation support reliable systems.',
        'Practise answering with a "definition → why it matters → example" structure.',
    ],
}
