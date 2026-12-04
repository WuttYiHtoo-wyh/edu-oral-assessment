# Test answers for the sample question bank (AIML-201)

Use these to test the assessment by **reading an answer aloud**. Because you know exactly what was said, you can check:

1. **Transcription:** does the transcript match the text below?
2. **Follow-ups** (Phase 3): a *partial* answer should trigger the follow-up question; a *strong* answer should not.
3. **Marking** (Phase 4): strong should score high, partial in the middle, weak low.

Each answer takes about 20–45 seconds to read at a normal pace. Questions are drawn at random (5 of these 8), so find the question on screen in this list.

**Rubric reminder (D12):** C1 Accuracy 30%, C2 Depth 30%, C3 Application 25%, C4 Reasoning 15%, each scored 0–4.

> These are sample answers for testing only. Follow-up decisions and marks are still mocked until Phases 3–4, so today they will not react to which answer you read.

---

## AI-014 · Artificial Intelligence · Learning paradigms (Easy)

**Question:** Explain the difference between supervised, unsupervised and reinforcement learning, with an example of each.

**Must-have points:** supervised uses labelled data · unsupervised finds structure without labels · reinforcement learns from rewards · one valid example of each.

**Strong answer** (expected: no follow-up, high marks)
> Supervised learning trains a model on labelled data, so every input has a known correct output. For example, classifying emails as spam or not spam using emails that people have already labelled. Unsupervised learning has no labels; it looks for structure in the data by itself, for example clustering customers into groups with similar buying habits. Reinforcement learning is different again: an agent takes actions in an environment and learns from rewards and penalties, like a program that learns to play chess by winning and losing games. I would choose supervised learning when I have good labelled data, unsupervised when I want to explore data without labels, and reinforcement learning when the problem is a sequence of decisions.

**Partial answer** (expected: follow-up, middle marks; missing the reinforcement example and when to use each)
> Supervised learning uses labelled data, like predicting house prices from past sales. Unsupervised learning doesn't have labels and groups similar things together, like customer segments. Reinforcement learning is about rewards.

**Weak answer** (expected: low marks; contains the misconception that unsupervised learning needs labels)
> Supervised learning is when a person supervises the computer while it learns. Unsupervised learning is when it learns with labels but nobody checks it. Reinforcement learning is when you train the model again to make it stronger.

**Follow-up question:** When would you choose reinforcement learning over supervised learning?
> **Good follow-up answer:** When there are no correct labels for each step, but you can tell whether an outcome is good or bad. For example, a robot learning to walk or a game-playing agent: you can't label every move, but you can reward it for reaching the goal.

---

## ML-031 · Machine Learning · Model evaluation (Medium)

**Question:** What is overfitting, and how would you detect and reduce it?

**Must-have points:** learns noise in training data · good on training, poor on unseen data · detected with a validation or test set · reduced with regularisation, more data, simpler models or early stopping.

**Strong answer**
> Overfitting is when a model learns the training data too closely, including its noise and random patterns, so it performs very well on the training data but poorly on new, unseen data. To detect it, I would keep a separate validation set, or use cross-validation, and compare the scores. If the training accuracy is high but the validation accuracy is much lower, or starts to drop while training continues, the model is overfitting. To reduce it, I could use regularisation such as L1 or L2, collect more training data, choose a simpler model, or use early stopping. This is really the bias–variance trade-off: an overfitted model has low bias but high variance.

**Partial answer** (missing how to detect it)
> Overfitting is when the model learns the training data too well, including the noise, so it does really well on training data but badly on new data. To reduce it you can use regularisation, get more data, or use a simpler model.

**Weak answer** (misconception: more training always fixes it)
> Overfitting is when the model is too big for the computer and runs out of memory. You fix it by training it for longer so it learns more.

**Follow-up question:** You mentioned the model does well on training data but not on new data. How would you actually detect that this is happening?
> **Good follow-up answer:** I would split the data into training and validation sets and compare the scores. If the training accuracy keeps going up but the validation accuracy stops improving or drops, that is a sign of overfitting. Cross-validation also helps to check this more reliably.

---

## DA-008 · Data Analysis · Descriptive statistics (Easy)

**Question:** Explain the difference between the mean and the median, and when you would use each.

**Must-have points:** definition of the mean · definition of the median · the mean is affected by outliers · use the median for skewed data.

**Strong answer**
> The mean is the average: you add up all the values and divide by how many there are. The median is the middle value when the data is sorted in order. The key difference is that the mean is pulled by outliers, while the median is not. For example, if one person in a group earns ten million dollars, the mean salary jumps up, but the median barely changes. So I would use the median for skewed data, like incomes or house prices, and the mean for roughly symmetric data, like exam scores, where the two are about the same anyway.

**Partial answer** (missing when to use each and outliers)
> The mean is the average of all the numbers, and the median is the number in the middle when you put them in order.

**Weak answer** (misconception: confuses the median with the mode)
> The mean and the median are basically the same thing. The median is the number that appears the most often in the data.

**Follow-up question:** Can you give a real dataset where the median is the better summary?
> **Good follow-up answer:** House prices in a city. A few very expensive mansions make the mean much higher than what a typical home costs, so the median gives a fairer picture.

---

## SE-022 · Software Engineering · Testing (Medium)

**Question:** What is unit testing, and why is it important in software development?

**Must-have points:** tests the smallest units of code in isolation · catches regressions early · supports safe refactoring.

**Strong answer**
> Unit testing means testing the smallest pieces of code, such as a single function or class, on their own and in isolation. If the code depends on something like a database, we replace it with a mock so the test only checks that one unit. It is important because it catches bugs early, when they are cheap to fix, and because the tests run automatically, they catch regressions when someone changes the code later. That gives developers the confidence to refactor safely. For example, for a function that calculates a discount, I would test that a price of 100 with a 10 percent discount returns 90, and also test edge cases like a zero price.

**Partial answer** (missing why it matters: regressions and safe refactoring; follow-up expected)
> Unit testing means testing small pieces of code, like individual functions, on their own, to check that each one gives the right result.

**Weak answer** (misconception: unit tests replace all other testing)
> Unit testing is when the testing team checks the whole application at the end before release. If you do unit testing you don't need any other kind of testing.

**Follow-up question:** Can you give an example of a specific unit test you might write?
> **Good follow-up answer:** For a function that calculates a discount, I would write a test that passes in a price of 100 and a 10 percent discount and checks that the result is 90. I would also test edge cases like a zero price or a negative discount.

---

## ML-047 · Machine Learning · Classification metrics (Hard)

**Question:** Explain precision and recall, and describe a situation where you would prioritise one over the other.

**Must-have points:** precision = share of predicted positives that are correct · recall = share of actual positives found · the trade-off between them · a situation that justifies prioritising one.

**Strong answer**
> Precision is, out of everything the model predicted as positive, how many were actually positive. Recall is, out of all the real positives, how many the model managed to find. There is usually a trade-off: if you lower the decision threshold to catch more positives, recall goes up but precision usually goes down, because you also get more false positives. Which one matters more depends on the cost of each mistake. In cancer screening I would prioritise recall, because missing a sick patient, a false negative, is much worse than a false alarm that leads to another test. For a spam filter I would prioritise precision, because sending an important email to the spam folder is worse than letting one spam message through. The F1 score combines both when you need a balance.

**Partial answer** (missing the trade-off)
> Precision is how many of the predicted positives are actually positive, and recall is how many of the actual positives the model found. In medical screening I think recall is more important because you do not want to miss sick patients.

**Weak answer** (misconception: they are the same as accuracy)
> Precision and recall are both ways of saying accuracy. Precision means the model is very accurate and recall means it remembers the training data. You always want both to be one hundred percent.

**Follow-up question:** What happens to precision when you push recall higher?
> **Good follow-up answer:** It usually goes down. To find more of the real positives, the model has to label more things as positive, so it also makes more false positives, which lowers precision.

---

## AI-021 · Artificial Intelligence · Responsible AI (Medium)

**Question:** What is algorithmic bias, and how can it be reduced when building an AI system?

**Must-have points:** systematic unfair outcomes for some groups · often comes from biased or unrepresentative data · reduced by better data, testing across groups and human oversight.

**Strong answer**
> Algorithmic bias is when an AI system produces systematically unfair outcomes for certain groups of people, for example by gender, age or ethnicity. It usually comes from the training data: if the data is unrepresentative or reflects past discrimination, the model learns those patterns. A well-known example is a hiring tool that ranked women lower because it was trained on past hiring decisions that favoured men. To reduce bias, I would collect more balanced and representative data, measure the model's performance separately for each group using fairness metrics, and keep human oversight, so that important decisions can be reviewed and challenged before they affect people.

**Partial answer** (missing human oversight and an example)
> Algorithmic bias is when an AI system gives unfair results for certain groups of people, usually because the training data was not representative. You can reduce it by collecting more balanced data and testing the model on different groups before deploying it.

**Weak answer** (misconception: algorithms are neutral)
> Computers just follow maths, so algorithms can't really be biased. Bias only happens when a person uses the result in the wrong way.

**Follow-up question:** How would you test whether a model treats different groups fairly?
> **Good follow-up answer:** I would split the test data by group, for example by gender or age, and compare metrics like accuracy, false positive rate and approval rate for each group. Large differences would show the model is treating some groups unfairly.

---

## SE-009 · Software Engineering · Version control (Easy)

**Question:** Why do software teams use version control systems such as Git?

**Must-have points:** tracks the history of changes · lets several people work on the same code · allows going back to earlier versions.

**Strong answer**
> Version control keeps a complete history of every change to the code: who changed what, when and why. That means if a change breaks something, the team can find it and go back to an earlier working version. It also lets many developers work on the same project at the same time. Each person works on their own branch, for example for a new feature, and then opens a pull request so teammates can review the code before it is merged into the main branch. If two people change the same lines, Git shows a merge conflict for them to resolve. So it is much more than a backup: it is how a team collaborates safely.

**Partial answer** (missing going back to earlier versions; follow-up expected)
> Teams use version control to keep track of every change to the code, so they can see who changed what and when. It also lets many people work on the same project at the same time.

**Weak answer** (misconception: it is only a backup)
> Git is basically a backup. You upload your code there at the end of the day so you don't lose it if your laptop breaks.

**Follow-up question:** Can you describe how a team would use branches when working on a new feature?
> **Good follow-up answer:** Each developer creates a new branch for their feature, works there without affecting the main branch, and then opens a pull request so others can review the code before it is merged back.

---

## DA-015 · Data Analysis · Data preparation (Medium)

**Question:** What steps would you take to clean a dataset before analysing it?

**Must-have points:** handle missing values · remove or fix duplicates and errors · check data types and formats · identify outliers.

**Strong answer**
> First I would explore the data to understand each column. Then I would handle missing values. I wouldn't just delete those rows; I would check how many are missing and why, and then decide whether to remove them or fill them, for example with the median. Next I would remove duplicate rows and fix obvious errors, like a negative age. I would check that every column has the correct data type and format, such as dates stored as dates, and standardise categories, so that "SG" and "Singapore" become one value. Then I would look for outliers and decide whether they are errors or real values. Finally, I would document every cleaning step so the analysis can be repeated.

**Partial answer** (missing data types and outliers)
> First I would look for missing values and decide whether to fill them or remove them. Then I would remove any duplicate rows so each record only appears once.

**Weak answer** (misconception: always delete rows with missing values)
> I would just delete every row that has any missing value, and then start the analysis straight away.

**Follow-up question:** How would you decide what to do with missing values?
> **Good follow-up answer:** It depends on how much is missing and why. If only a few rows are missing at random, I might remove them. If a lot is missing, I would fill the gaps, for example with the median for numbers or the most common value for categories, or flag them as missing, so I don't lose too much data or bias the results.
