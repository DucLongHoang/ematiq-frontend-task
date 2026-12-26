const directive = /^\s*(oxlint-disable|eslint-disable|@ts-expect-error)/;

export default {
  meta: { name: "local" },
  rules: {
    "no-comments": {
      meta: {
        type: "suggestion",
        docs: { description: "Disallow comments other than tool directives." },
      },
      create(context) {
        return {
          Program() {
            for (const comment of context.sourceCode.getAllComments()) {
              if (!directive.test(comment.value)) {
                context.report({
                  node: comment,
                  message:
                    "No comments. Rename, extract a function, or write a test that states it.",
                });
              }
            }
          },
        };
      },
    },
  },
};
