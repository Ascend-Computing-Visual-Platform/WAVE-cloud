import { autocompletion, type Completion, type CompletionContext } from "@codemirror/autocomplete";

const LS_COMPLETIONS: Completion[] = [
  {
    label: "View",
    type: "keyword",
    detail: "根容器",
    apply: "<View>\n  \n</View>",
  },
  {
    label: "Image",
    type: "keyword",
    detail: "图像",
    apply: '<Image name="image" value="$image"/>',
  },
  {
    label: "Header",
    type: "keyword",
    apply: '<Header value="Title"/>',
  },
  {
    label: "PolygonLabels",
    type: "keyword",
    detail: "多边形标注",
    apply: '<PolygonLabels name="label" toName="image">\n  \n</PolygonLabels>',
  },
  {
    label: "RectangleLabels",
    type: "keyword",
    apply: '<RectangleLabels name="label" toName="image">\n  \n</RectangleLabels>',
  },
  {
    label: "Choices",
    type: "keyword",
    apply: '<Choices name="choice" toName="image">\n  \n</Choices>',
  },
  {
    label: "Label",
    type: "variable",
    apply: '<Label value="Class" background="blue"/>',
  },
  {
    label: "Choice",
    type: "variable",
    apply: '<Choice value="Option"/>',
  },
];

function templateXmlAutocomplete(context: CompletionContext) {
  const tagMatch = context.matchBefore(/<\/?[\w-]*$/);
  if (tagMatch) {
    return {
      from: tagMatch.from,
      options: LS_COMPLETIONS,
      validFor: /^<\/?[\w-]*$/,
    };
  }

  const wordMatch = context.matchBefore(/[\w-]+$/);
  if (wordMatch && wordMatch.text.length > 0) {
    const filtered = LS_COMPLETIONS.filter((item) =>
      item.label.toLowerCase().startsWith(wordMatch.text.toLowerCase()),
    );
    if (filtered.length > 0) {
      return { from: wordMatch.from, options: filtered };
    }
  }

  return context.explicit
    ? { from: context.pos, options: LS_COMPLETIONS }
    : null;
}

export function projectTemplateXmlCompletions() {
  return autocompletion({
    override: [templateXmlAutocomplete],
    activateOnTyping: true,
    defaultKeymap: true,
    maxRenderedOptions: 12,
  });
}
