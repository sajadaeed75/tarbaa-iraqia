export function getCorrectQuestionPoints(
  questionPoints: number,
  doubleActive: boolean
): number {
  return doubleActive ? questionPoints * 2 : questionPoints;
}

export function getStealQuestionPoints(questionPoints: number): number {
  return questionPoints;
}
