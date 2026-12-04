// Sample data for the Phase 1 prototype. No real learner data (plan.md D20).
// Later phases replace this with the Django API.

export const learner = {
  name: 'Alex Tan',
  id: 'LRN-204816',
  email: 'alex.tan@example.com',
}

export const assessment = {
  title: 'Oral Assessment',
  module: 'AI & Machine Learning Foundations',
  code: 'AIML-201',
  type: 'Summative',
  questionCount: 5,
  thinkingSeconds: 30,
  answerSeconds: 180,
  followUpSeconds: 120,
  totalMinutes: 35,
  replaysPerQuestion: 2,
}

export type CriterionId = 'C1' | 'C2' | 'C3' | 'C4'

export type Criterion = {
  id: CriterionId
  name: string
  weight: number // percent
  description: string
}

export const criteria: Criterion[] = [
  { id: 'C1', name: 'Accuracy', weight: 30, description: 'Facts, definitions and concepts are correct.' },
  { id: 'C2', name: 'Depth of understanding', weight: 30, description: 'Explains why and how, not just what.' },
  { id: 'C3', name: 'Application & examples', weight: 25, description: 'Applies ideas to realistic scenarios.' },
  { id: 'C4', name: 'Reasoning & structure', weight: 15, description: 'The explanation is logically organised.' },
]

export const gradeBands = [
  { min: 85, label: 'Distinction' },
  { min: 70, label: 'Merit' },
  { min: 50, label: 'Pass' },
  { min: 0, label: 'Fail' },
]

export type Question = {
  id: string
  subject: string
  topic: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  text: string
  mockAnswer: string
  followUp?: { text: string; mockAnswer: string }
  scores: Record<CriterionId, number> // 0–4
  good: string
  missing: string
}

export const questions: Question[] = [
  {
    id: 'AI-014',
    subject: 'Artificial Intelligence',
    topic: 'Learning paradigms',
    difficulty: 'Easy',
    text: 'Explain the difference between supervised, unsupervised and reinforcement learning, with an example of each.',
    mockAnswer:
      'Supervised learning uses labelled data, so the model learns a mapping from inputs to known outputs, like classifying emails as spam or not spam. Unsupervised learning has no labels and looks for structure, for example clustering customers into segments. Reinforcement learning is where an agent learns by trial and error from rewards, like a program learning to play a game.',
    scores: { C1: 4, C2: 3, C3: 3, C4: 4 },
    good: 'Clear, correct definitions of all three paradigms, each with a valid example.',
    missing: 'Could explain when you would choose each approach in practice.',
  },
  {
    id: 'ML-031',
    subject: 'Machine Learning',
    topic: 'Model evaluation',
    difficulty: 'Medium',
    text: 'What is overfitting, and how would you detect and reduce it?',
    mockAnswer:
      'Overfitting is when the model learns the training data too well, including the noise, so it does really well on training data but badly on new data. To reduce it you can use regularisation, get more data, or use a simpler model.',
    followUp: {
      text: 'You mentioned the model does well on training data but not on new data. How would you actually detect that this is happening?',
      mockAnswer:
        'I would split the data into training and validation sets and compare the scores. If the training accuracy keeps going up but the validation accuracy stops improving or drops, that is a sign of overfitting. Cross-validation also helps to check this more reliably.',
    },
    scores: { C1: 3, C2: 3, C3: 3, C4: 3 },
    good: 'Correct definition and good remedies. The follow-up answer clearly explained detection using a validation set.',
    missing: 'Early stopping and the bias–variance trade-off were not mentioned.',
  },
  {
    id: 'DA-008',
    subject: 'Data Analysis',
    topic: 'Descriptive statistics',
    difficulty: 'Easy',
    text: 'Explain the difference between the mean and the median, and when you would use each.',
    mockAnswer:
      'The mean is the average, you add everything and divide by the count. The median is the middle value when you sort the data. The mean is affected by outliers but the median is not, so for skewed data like salaries or house prices the median is usually a better summary.',
    scores: { C1: 3, C2: 3, C3: 4, C4: 3 },
    good: 'Accurate definitions and an excellent real-world example of skewed data.',
    missing: 'Could mention that the two are equal for symmetric distributions.',
  },
  {
    id: 'SE-022',
    subject: 'Software Engineering',
    topic: 'Testing',
    difficulty: 'Medium',
    text: 'What is unit testing, and why is it important in software development?',
    mockAnswer:
      'Unit testing means testing small pieces of code, like individual functions, on their own. It is important because it catches bugs early and gives you confidence when you change code later.',
    followUp: {
      text: 'Can you give an example of a specific unit test you might write?',
      mockAnswer:
        'For a function that calculates a discount, I would write a test that passes in a price of 100 and a 10 percent discount and checks that the result is 90. I would also test edge cases like a zero price or a negative discount.',
    },
    scores: { C1: 3, C2: 2, C3: 3, C4: 3 },
    good: 'Correct definition and a concrete, well-chosen example including edge cases.',
    missing: 'Did not explain isolation from dependencies (for example mocking) or how unit tests support refactoring.',
  },
  {
    id: 'ML-047',
    subject: 'Machine Learning',
    topic: 'Classification metrics',
    difficulty: 'Hard',
    text: 'Explain precision and recall, and describe a situation where you would prioritise one over the other.',
    mockAnswer:
      'Precision is how many of the predicted positives are actually positive, and recall is how many of the actual positives the model found. In medical screening I think recall is more important because you do not want to miss sick patients.',
    scores: { C1: 2, C2: 2, C3: 2, C4: 3 },
    good: 'Definitions are broadly correct and the medical example is appropriate.',
    missing: 'The trade-off between precision and recall and the cost of false positives were not explained.',
  },
]

export const practiceQuestion = 'To get comfortable, tell me briefly what you enjoyed most about this module.'

export const practiceMockAnswer =
  'I really enjoyed the machine learning part, especially building a simple classifier and seeing how changing the features affected the accuracy.'

export const assessorIntro = [
  'Hello, and welcome. I will be your assessor today.',
  'I will ask you five questions about this module, one at a time. You will have thirty seconds to think before each answer, and up to three minutes to respond.',
  'Sometimes I may ask a short follow-up question. That is completely normal, and it is not a sign that your answer was wrong.',
  'Before we begin, let us try a practice question. It will not be marked.',
]

export const closingLine =
  'Thank you. That is the end of the assessment. I will now review your answers and prepare your feedback.'

export const resultSummary =
  'You showed solid understanding across the module, with particularly strong explanations of core concepts and good real-world examples. Your answers on classification metrics and testing would benefit from more depth on trade-offs and reasoning.'

export const strengths = [
  'Accurate, clearly structured definitions of core concepts.',
  'Strong real-world examples, especially for skewed data and learning paradigms.',
  'Used the follow-up questions well to extend and improve your answers.',
]

export const improvements = [
  'Explain trade-offs, such as precision versus recall, and the cost of each type of error.',
  'Go beyond "what" to explain "why", for example why isolation matters in unit testing.',
  'Mention evaluation techniques such as early stopping and cross-validation proactively.',
]

export const nextSteps = [
  'Review the precision–recall trade-off and practise explaining it with a confusion matrix.',
  'Read about test doubles (mocks and stubs) and how they support refactoring.',
  'Practise answering with a "definition → why it matters → example" structure.',
]
