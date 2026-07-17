/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'assert/strict';

import LlmsTxtAudit from '../../../audits/agentic/llms-txt.js';

describe('Agentic: llms.txt audit', () => {
  it('fails when the network request for /llms.txt fails entirely (no status)', () => {
    // The gatherer returns status: null when the fetch throws (network error).
    const testData = [
      {status: null, content: null},
      {status: 0, content: null},
    ];

    testData.forEach(LlmsTxt => {
      const artifacts = {LlmsTxt};
      const auditResult = LlmsTxtAudit.audit(artifacts);

      assert.equal(auditResult.score, 0);
      expect(auditResult.explanation).toBeDisplayString('Fetch of llms.txt failed');
    });
  });

  it('fails when request for /llms.txt returns a HTTP500+ error', () => {
    const testData = [
      {
        status: 500,
        content: null,
      },
      {
        status: 503,
        content: 'There is some content',
      },
      {
        status: 599,
        content: null,
      },
    ];

    testData.forEach(LlmsTxt => {
      const artifacts = {
        LlmsTxt,
      };

      const auditResult = LlmsTxtAudit.audit(artifacts);
      assert.equal(auditResult.score, 0);
    });
  });

  it('fails when llms.txt file is missing required elements', () => {
    const testData = [
      {
        LlmsTxt: {
          status: 200,
          content: 'Long enough file with a link [Link](https://example.com) but no H1.',
        },
        expectedErrors: 1, // Missing H1
      },
      {
        LlmsTxt: {
          status: 200,
          content: '# Title\nThis file is long enough and has an H1 header but no links.',
        },
        expectedErrors: 1, // Missing links
      },
      {
        LlmsTxt: {
          status: 200,
          content: '# Title\n[Link](url)',
        },
        expectedErrors: 1, // Too short
      },
      {
        LlmsTxt: {
          status: 200,
          content: 'Short text with no H1 and no links',
        },
        expectedErrors: 3, // Missing H1, Missing links, Too short
      },
      {
        LlmsTxt: {
          status: 200,
          content: '',
        },
        expectedErrors: 3, // Missing H1, Missing links, Too short
      },
      {
        // ## is an H2 header, so it must not satisfy the H1 requirement.
        LlmsTxt: {
          status: 200,
          content: '## Section\nLong enough file with a link [Link](https://example.com) but only an H2.',
        },
        expectedErrors: 1, // Missing H1 only
      },
    ];

    testData.forEach(({LlmsTxt, expectedErrors}) => {
      const artifacts = {
        LlmsTxt,
      };

      const auditResult = LlmsTxtAudit.audit(artifacts);

      assert.equal(auditResult.score, 0);
      assert.equal(auditResult.details.items.length, expectedErrors);
    });
  });

  it('fails when llms.txt violates the required document structure', () => {
    const testData = [
      {
        LlmsTxt: {
          status: 200,
          content: 'Some intro text first.\n\n# Title\n\nA link [Link](https://example.com) to pass.',
        },
        expectedErrors: 1, // H1 is not the first element
      },
      {
        LlmsTxt: {
          status: 200,
          content: '# Title\n\n> Summary\n\n# Second Title\n\nA link [Link](https://example.com) here.',
        },
        expectedErrors: 1, // Multiple H1 headers
      },
      {
        LlmsTxt: {
          status: 200,
          content: '# Title\n\n> Summary\n\n## Section\n\n### Subsection\n\n- [Link](https://example.com)',
        },
        expectedErrors: 1, // H3 header is not allowed
      },
      {
        // A blockquote before the H1 misplaces both the H1 and the blockquote.
        LlmsTxt: {
          status: 200,
          content: '> Summary first\n\n# Title\n\nA link [Link](https://example.com) to pass.',
        },
        expectedErrors: 2,
      },
    ];

    testData.forEach(({LlmsTxt, expectedErrors}) => {
      const artifacts = {
        LlmsTxt,
      };

      const auditResult = LlmsTxtAudit.audit(artifacts);

      assert.equal(auditResult.score, 0);
      assert.equal(auditResult.details.items.length, expectedErrors);
    });
  });

  it('reports a specific message for each structural error', () => {
    const artifacts = {
      LlmsTxt: {
        status: 200,
        content: 'Intro before title.\n\n> Early summary\n\n# Title\n\n### Deep section\n\n' +
          '# Another H1\n\n[Link](https://example.com)',
      },
    };

    const auditResult = LlmsTxtAudit.audit(artifacts);

    assert.equal(auditResult.score, 0);
    const messages = auditResult.details.items.map(item => item.message);
    assert.equal(messages.length, 4);
    expect(messages[0]).toBeDisplayString('The H1 header must be the first element in the file.');
    expect(messages[1]).toBeDisplayString(
      'File contains multiple H1 headers, but only a single H1 header is allowed.');
    expect(messages[2]).toBeDisplayString(
      'The blockquote summary must be placed directly after the H1 header.');
    expect(messages[3]).toBeDisplayString(
      'File contains header levels other than H1 and H2 (e.g., "### Subsection").');
  });

  it('fails when request for /llms.txt is a redirect (3xx)', () => {
    // 3xx responses have no body, so content is null. The audit throws because
    // it has no redirect branch — this documents that known behaviour.
    const testData = [
      {status: 301, content: null},
      {status: 302, content: null},
    ];

    testData.forEach(LlmsTxt => {
      const artifacts = {LlmsTxt};

      assert.throws(
        () => LlmsTxtAudit.audit(artifacts),
        /Status \d+ was valid, but content was null/
      );
    });
  });

  it('not applicable when there is no llms.txt', () => {
    const testData = [
      {
        status: 404,
        content: 'invalid content',
      },
      {
        status: 401,
        content: 'invalid content',
      },
    ];

    testData.forEach(LlmsTxt => {
      const artifacts = {
        LlmsTxt,
      };

      const auditResult = LlmsTxtAudit.audit(artifacts);
      assert.equal(auditResult.score, 1);
      assert.equal(auditResult.notApplicable, true);
    });
  });

  it('passes when llms.txt is valid Markdown', () => {
    const testData = [
      {
        status: 200,
        content: `# Title\nLong enough file with a link [Link](https://example.com) to pass.`,
      },
      {
        status: 201,
        content: `# Another Title\n\nLong enough with a link [Link](https://example.com) as required.`,
      },
      {
        status: 200,
        content: `
# Title with spacing

This content is long enough to pass the length check and has a link [Here](https://example.com).
`,
      },
      {
        status: 200,
        content: `\uFEFF# Title with BOM

This content is long enough to pass the length check and has a link [Here](https://example.com).
`,
      },
      {
        // A file following the full llms.txt structure: H1, blockquote summary,
        // details section, H2-delimited file lists, and an Optional section.
        status: 200,
        content: `# Title

> A short summary of the project with key information.

Some more details about the project, without any headers.

## Docs

- [Quick start](https://example.com/quickstart.md): an introduction
- [Reference](https://example.com/reference.md)

## Optional

- [Extra](https://example.com/extra.md)
`,
      },
      {
        // Headers and blockquotes inside fenced code blocks are plain content
        // and must not trigger structural errors.
        status: 200,
        content: `# Title

> Summary blockquote.

\`\`\`
# not a header, just code
> not a blockquote
### also not a header
\`\`\`

A link [Link](https://example.com) so the link check passes.
`,
      },
      {
        // A blockquote after other content is legal details-section content,
        // not a misplaced summary.
        status: 200,
        content: `# Title

Some details about the project.

> Note: attribution is required.

A link [Link](https://example.com) so the link check passes.
`,
      },
      {
        // Lines indented with 4+ spaces are code blocks, not headers.
        status: 200,
        content: `# Title

> Summary blockquote.

    # install the tool
    npm install -g some-tool

A link [Link](https://example.com) so the link check passes.
`,
      },
      {
        // A ~~~ fence is only closed by ~~~, so the \`\`\` lines and the
        // header inside stay plain content.
        status: 200,
        content: `# Title

> Summary blockquote.

~~~
\`\`\`
# header inside a fenced example
\`\`\`
~~~

A link [Link](https://example.com) so the link check passes.
`,
      },
    ];

    testData.forEach(LlmsTxt => {
      const artifacts = {
        LlmsTxt,
      };

      const auditResult = LlmsTxtAudit.audit(artifacts);
      assert.equal(auditResult.score, 1);
    });
  });
});
