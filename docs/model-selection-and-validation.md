# Model selection and validation

This section describes how the maternal risk model was chosen and how that choice was checked. The work uses the public Maternal Health Risk dataset (Ahmed and Kashem, 2020), drawn from hospitals and clinics in Bangladesh and published through the UCI Machine Learning Repository. It is a secondary dataset. It is not a primary collection from Zimbabwean clinics, and the results should be read with that limit in mind.

The published file contains 1,014 records. Exact duplicate rows were removed, leaving 452 unique records for modelling. There were no missing values. Each record has an expert-assigned risk label with three classes: low risk (234 records, 51.8%), medium risk (106 records, 23.5%), and high risk (112 records, 24.8%). The six recorded measurements are age, systolic blood pressure, diastolic blood pressure, blood glucose, body temperature, and heart rate.

The practical question is which mothers the model marks as high risk. Missing a high-risk case is treated as the more serious error, so the selection rule privileges detection of that class. The model is a research model for this dissertation. It is separate from any written clinical rules used in a demonstration application.

All random steps used a fixed seed of 42, so the split and the searches can be repeated.

## How a choice was accepted

Every modelling decision used the same rule, and the rule was applied only on the validation data:

1. Choose the option with the highest high-risk recall.
2. If two options have the same high-risk recall, choose the one with the higher macro-F1.

High-risk recall is the share of truly high-risk women that the model correctly labels as high risk. It is the sensitivity of the high-risk class. Macro-F1 is the average of the F1 scores of the three classes, so a gain on high risk cannot hide a collapse on low or medium risk. Accuracy was calculated and reported. It was not used to choose a model, because the classes are uneven and accuracy can look acceptable while high-risk cases are missed.

Decisions were made in a fixed order. The algorithm was chosen first, then the feature set, then the way class imbalance was handled, then the hyperparameters. Each later step used the winner of the step before it. The test data were not consulted while those choices were open. They were scored once the configuration was locked.

## How the data were divided

The 452 records were divided at random into three parts, stratified by risk label so that each part kept a similar mix of low, medium, and high risk.

| Part | Records | Share | Purpose |
|---|---|---|---|
| Training | 316 | 70% | Fit each candidate model |
| Validation | 67 | 15% | Choose the algorithm, features, imbalance method, and hyperparameters |
| Test | 69 | 15% | One estimate after every choice was locked |

Two further checks used these parts in a defined way. Stratified five-fold cross-validation was run on the combined training and validation records (383 records). The test records stayed out of those folds. After the final model was fit, uncertainty on the test scores was estimated by drawing 1,000 bootstrap samples of the 69 test predictions and taking the 2.5th and 97.5th percentiles as a 95% interval.

Oversampling, class weights, and feature ranking were computed from the training labels only. The validation set was used to score those options. The test set was held out of that scoring.

Cross-validation and the test set answer different questions. Cross-validation shows how much the scores move when the training pool is split in different ways. The test set shows what the locked model scores on records that were not used to choose it. Because the same 67 validation records were reused for every decision, the test figures, together with their intervals, are the figures to quote as the final performance.

## Choice of algorithm

Five classifiers were trained on the six raw measurements, with settings that give extra weight to less common classes where the method allows it.

| Model | What it is |
|---|---|
| LightGBM | Gradient-boosted decision trees. Each new tree corrects the errors of the trees already built. |
| XGBoost | A second gradient-boosted tree method, with a different splitting and regularisation scheme. |
| Random Forest | Many decision trees trained on random subsets of the data, with the trees voting together. |
| Support vector machine | A radial-basis (RBF) classifier. Measurements were standardised before fitting so that blood pressure and age were on a comparable scale. |
| Multilayer perceptron | A small neural network with two hidden layers (64 units, then 32). Measurements were standardised. Training stopped early when a portion of the training data stopped improving. |

Validation scores decided the winner. Test scores are shown beside them so the comparison can be read in full. They were not the basis of the choice.

| Model | Validation high-risk recall | Validation macro-F1 | Test macro-F1 | Test high-risk recall | Test ROC-AUC |
|---|---|---|---|---|---|
| LightGBM | 0.765 | 0.609 | 0.590 | 0.706 | 0.763 |
| Random Forest | 0.765 | 0.604 | 0.579 | 0.765 | 0.727 |
| Support vector machine | 0.706 | 0.663 | 0.553 | 0.706 | 0.740 |
| XGBoost | 0.647 | 0.569 | 0.562 | 0.647 | 0.754 |
| Multilayer perceptron | 0.647 | 0.622 | 0.505 | 0.529 | 0.754 |

LightGBM and Random Forest tied on validation high-risk recall at 0.765. LightGBM was selected because its validation macro-F1 was slightly higher (0.609 against 0.604). The support vector machine had the highest validation macro-F1 (0.663), and a lower validation high-risk recall (0.706), so the primary rule set it aside. The same ranking, with LightGBM first, was obtained when the five models were compared again after the two engineered features described below had been added.

On the test set, Random Forest’s high-risk recall (0.765) was higher than LightGBM’s (0.706). That reversal is reported here. It does not replace the validation rule that was fixed before the test set was opened. All later experiments therefore use LightGBM.

ROC-AUC in this table is the macro-average of one-versus-rest areas under the curve. It measures how well the predicted probabilities rank the classes, independently of a single cut-off.

## Choice of features

With LightGBM fixed, three feature sets were compared.

The raw set is the six measurements listed above. The engineered set adds two quantities that can be calculated from those measurements and that have a clinical reading:

- Shock index is heart rate divided by systolic blood pressure. A higher value indicates greater circulatory strain.
- Pulse pressure is systolic blood pressure minus diastolic blood pressure. It reflects the pressure gap across the cardiac cycle.

The third set asked recursive feature elimination whether a smaller subset of those eight would do as well. The method ranked features on the training data, then the number of features to keep was chosen by validation high-risk recall. When two counts tied, the larger count was kept. Recursive feature elimination retained all eight features, so the third set is the same as the engineered set.

| Feature set | Number of features | Validation high-risk recall | Validation macro-F1 | Validation ROC-AUC | Test macro-F1 | Test high-risk recall |
|---|---|---|---|---|---|---|
| Raw measurements | 6 | 0.765 | 0.609 | 0.796 | 0.590 | 0.706 |
| Raw plus shock index and pulse pressure | 8 | 0.765 | 0.618 | 0.801 | 0.581 | 0.706 |
| Recursive feature elimination | 8 (all kept) | 0.765 | 0.618 | 0.801 | 0.581 | 0.706 |

High-risk recall on the validation set was the same for the raw and engineered sets. The engineered set was selected because its validation macro-F1 was higher (0.618 against 0.609) and its validation ROC-AUC was slightly higher (0.801 against 0.796). On the test set, macro-F1 was a little lower for the engineered set (0.581 against 0.590) and high-risk recall was unchanged. That test comparison is part of the record. The pre-specified rule still keeps the engineered set, and every later experiment uses all eight features.

## Choice of imbalance method

Low risk is about half of the records, and medium and high risk are each about a quarter. Three ways of handling that imbalance were compared, still with LightGBM and the eight features. Validation and test records were left unchanged in all three.

| Method | What was done | Training records | Validation high-risk recall | Validation macro-F1 | Test macro-F1 | Test high-risk recall |
|---|---|---|---|---|---|---|
| None | Train on the 316 records as they are | 316 | 0.765 | 0.605 | 0.580 | 0.706 |
| SMOTE | Create synthetic training examples of the minority classes until the classes are balanced. Applied to the training set only | 492 | 0.647 | 0.605 | 0.624 | 0.765 |
| Class weights | Keep the 316 records, and increase the penalty when the model misses a less common class | 316 | 0.765 | 0.618 | 0.581 | 0.706 |

Class weights were selected. They matched the unweighted model on validation high-risk recall (0.765) and had a higher validation macro-F1 (0.618 against 0.605). SMOTE lowered validation high-risk recall to 0.647, so the rule rejected it.

On the test set the picture is different. SMOTE reached a high-risk recall of 0.765 and a macro-F1 of 0.624, against 0.706 and 0.581 for class weights. That gap is a real result and should be shown. The selection rule was fixed on the validation set before the test set was used, and class weights are the method carried into tuning and into the final model.




## Choice of hyperparameters

The selected LightGBM model, with eight features and class weights, was then tuned. A Bayesian search (Optuna, with a Tree-structured Parzen Estimator and the same seed of 42) ran 50 trials. Each trial trained on the 316 training records and was scored on the 67 validation records. The quantity being maximised was validation high-risk recall. After the search, trials were re-ranked so that a tie on that recall would be broken by validation macro-F1.

The search was allowed to vary the following settings:

| Setting | Meaning | Range searched | Chosen value |
|---|---|---|---|
| Number of trees | How many trees are added | 100 to 400 | 191 |
| Learning rate | How large a step each new tree takes | 0.01 to 0.20 | 0.013 |
| Number of leaves | How complex each tree may become | 8 to 64 | 47 |
| Minimum samples in a leaf | How small a terminal group may be | 5 to 40 | 20 |
| Feature fraction | Share of features considered at each split | 0.60 to 1.00 | 0.65 |
| Row fraction | Share of training rows used for each tree | 0.60 to 1.00 | 0.80 |
| Row resampling frequency | How often that row sample is redrawn | 0 to 5 | 0 |
| L1 penalty | Penalty on the size of leaf values | 0.001 to 10 | 4.34 |
| L2 penalty | Penalty on the square of leaf values | 0.001 to 10 | 0.011 |

The learning rate and the two penalties were searched on a logarithmic scale. The chosen model uses a low learning rate, a moderate number of trees, and a noticeable L1 penalty, which limits how sharply the trees fit the small training set.

| Variant | Validation high-risk recall | Validation macro-F1 | Test high-risk recall |
|---|---|---|---|
| Default LightGBM | 0.765 | 0.618 | 0.706 |
| Tuned LightGBM | 0.824 | 0.697 | 0.765 |

The tuned settings were selected. They improved both validation high-risk recall (0.824 against 0.765) and validation macro-F1 (0.697 against 0.618), and the test high-risk recall also rose (0.765 against 0.706).

## The model that was locked

The configuration taken forward is:

- Algorithm: LightGBM.
- Inputs: age, systolic blood pressure, diastolic blood pressure, blood glucose, body temperature, heart rate, shock index, and pulse pressure.
- Imbalance handling: class weights computed from the training labels.
- Hyperparameters: the tuned values in the table above.
- Final fit: the 316 training records and the 67 validation records together (383 records), using those already chosen settings.

Refitting on the validation records as well as the training records uses rows that already influenced the search. The test scores below are therefore a single estimate on a small held-out set. They are the right numbers to report, and they should be reported with the intervals in the next section.

## Checking the locked model

The checks in this section do not reopen the choice of algorithm or features. They describe how stable the locked model is, how reliable its probabilities are, and what happens at a chosen high-risk cut-off.

### Cross-validation

The 383 training and validation records were divided into five stratified folds. For each fold, the tuned LightGBM model was trained on four folds and scored on the fifth. The test records were not included.

| Fold | Accuracy | Macro-F1 | High-risk recall | ROC-AUC |
|---|---|---|---|---|
| 1 | 0.662 | 0.587 | 0.737 | 0.788 |
| 2 | 0.714 | 0.661 | 0.789 | 0.809 |
| 3 | 0.649 | 0.608 | 0.737 | 0.766 |
| 4 | 0.711 | 0.646 | 0.737 | 0.819 |
| 5 | 0.750 | 0.689 | 0.947 | 0.831 |
| Mean ± standard deviation | 0.697 ± 0.037 | 0.638 ± 0.037 | 0.789 ± 0.082 | 0.803 ± 0.023 |

Four of the five folds gave a high-risk recall of about 0.74 to 0.79. Fold 5 rose to 0.947, which pulls the mean up and widens the standard deviation. ROC-AUC moved less (0.766 to 0.831). With only about twenty high-risk cases in each fold, a change of two or three cases moves recall by a large amount. The spread is a property of the sample size, and it is the reason a single cross-validation mean should not be quoted without the standard deviation.

### Test estimate and bootstrap interval

One model was then fit on all 383 training and validation records and applied once to the 69 test records.

| Metric | Test estimate | Bootstrap mean | 95% interval |
|---|---|---|---|
| Accuracy | 0.667 | 0.665 | 0.551 to 0.768 |
| Macro-F1 | 0.584 | 0.577 | 0.465 to 0.694 |
| High-risk recall | 0.765 | 0.761 | 0.545 to 0.945 |
| ROC-AUC | 0.800 | 0.800 | 0.703 to 0.878 |

The interval for high-risk recall runs from 0.545 to 0.945. A point estimate of 0.765, read on its own, looks more precise than the sample supports. Any statement of final performance should include this interval.

### Calibration

Calibration asks whether a predicted probability matches the frequency of the event. Here the event is high risk versus not high risk, scored on the test set. The Brier score is the mean squared difference between the predicted probability and the actual outcome. A lower score is better.

| Probabilities | Brier score |
|---|---|
| As produced by the model | 0.089 |
| After isotonic recalibration | 0.082 |

Isotonic recalibration was fit on the probabilities from the combined training and validation records, then applied to the test probabilities. The improvement is small. The figure to associate with the trained model is 0.089. The recalibrated figure shows that a simple monotone adjustment recovered only a little reliability on this test set.

### Operating threshold

The three-class model assigns each woman to the class with the highest predicted probability. A separate question is where to place a cut-off on the probability of high risk alone, for a referral-style decision.

Probabilities from 0.30 to 0.70 were examined in steps of 0.05. The cut-off that was kept is the one with the highest sensitivity among those whose specificity is at least 0.85. Specificity here is the share of women who are not high risk and who are correctly left below the cut-off. The floor of 0.85 limits how many lower-risk women would be flagged.

| | Value |
|---|---|
| Cut-off on the high-risk probability | 0.30 |
| Sensitivity (high-risk recall at this cut-off) | 0.765 |
| Specificity | 0.885 |
| Precision | 0.684 |

This sweep was calculated on the test set. The value 0.30 is therefore an illustration of an operating point on the held-out records, rather than a cut-off that was locked on the validation set before the test records were seen. A cut-off intended for clinical use would need to be fixed on validation data, or on a later cohort, and only then measured on untouched records.

### Errors on the test set

For the high-risk class on the 69 test records, the locked model produced 13 true positives, 4 false negatives, and 5 false positives. The four false negatives are the high-risk cases the safety metric is designed to reduce. With only 17 high-risk women in the test set, those four cases are also why the bootstrap interval is wide: each missed or detected case changes recall by about six percentage points.

Shapley values for the high-risk class, averaged across the test records, ranked the inputs in this order: blood glucose, systolic blood pressure, body temperature, then age. That ordering is consistent with the clinical reading of the measurements. It is an explanation of this fitted model on this dataset, not a claim that those factors cause risk.

## What the metrics mean

| Metric | Plain meaning | Role in this study |
|---|---|---|
| High-risk recall | Of the women who truly are high risk, the share the model detects | Primary rule for every choice, and the main safety result |
| Macro-F1 | Average of the F1 scores for low, medium, and high risk. F1 itself balances precision and recall for one class | Tie-break when high-risk recall is equal |
| Macro precision and macro recall | The same average, taken separately for precision and for recall | Reported with the class-wise results |
| Accuracy | Share of all records given the correct label | Reported only. Uneven classes make it a weak guide |
| High-risk specificity | Of the women who are not high risk, the share the model does not call high risk | Reported, and used as the 0.85 floor in the cut-off sweep |
| ROC-AUC (one-versus-rest, macro average) | How well the probabilities rank each class against the other two, averaged across the three classes | Reported as a threshold-free measure of ranking |
| Precision, recall, and F1 for each class, with the number of cases | The same scores broken out for low, medium, and high risk | Used to see which class is driving a macro average |
| Confusion matrix | Counts of each true class against each predicted class | Used for the error counts above |
| Brier score | Average squared error of the high-risk probability | Calibration |
| Bootstrap 95% interval | The range that contains the middle 95% of scores when the test predictions are resampled 1,000 times | Uncertainty on the test estimate |

## Limits that belong with these results

The validation set contains 67 records, and it was used to choose the algorithm, the features, the imbalance method, and the outcome of 50 tuning trials. Reusing one small set can favour whichever option happens to fit those particular records. The test estimates, with their bootstrap intervals, are the performance figures for the locked model.

The test set itself contains 69 records, of which 17 are high risk in the error count above (13 detected and 4 missed). The 95% interval for high-risk recall, 0.545 to 0.945, is the quantitative statement of that limit.

Two comparisons that lost on validation looked stronger on the test set. Random Forest detected more high-risk test cases than LightGBM in the first comparison. SMOTE detected more high-risk test cases than class weights, and had a higher test macro-F1. Both results are reported. The study follows the validation rule that was set in advance.

The final model was refit on the validation records as well as the training records, and the probability cut-off of 0.30 was read from the test set. Those two facts belong next to the final numbers.

More than half of the published rows were exact duplicates (1,014 reduced to 452). The cohort is from Bangladesh. Neither the sample size nor the setting supports treating these scores as a performance claim for a clinic in Zimbabwe. A local labelled cohort would be required before that claim could be made.

