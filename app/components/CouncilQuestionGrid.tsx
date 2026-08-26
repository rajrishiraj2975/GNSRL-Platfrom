type CouncilQuestionGridProps = {
  questions: string[];
};

export const CouncilQuestionGrid = ({
  questions,
}: CouncilQuestionGridProps) => (
  <div className="councilQuestionGrid">
    {questions.map((question, questionIndex) => (
      <article className="domainQuestionCard plaHoverStandard" key={question} tabIndex={0}>
        <span>{String(questionIndex + 1).padStart(2, "0")}</span>
        <p>{question}</p>
      </article>
    ))}
  </div>
);
