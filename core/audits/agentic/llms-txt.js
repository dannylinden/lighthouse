/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import {Audit} from '../audit.js';
import * as i18n from '../../lib/i18n/i18n.js';

const HTTP_CLIENT_ERROR_CODE_LOW = 400;
const HTTP_SERVER_ERROR_CODE_LOW = 500;

const UIStrings = {
  /** Title of a Lighthouse audit that provides detail on the site's llms.txt file. Note: "llms.txt" is a canonical filename and should not be translated. This descriptive title is shown when the llms.txt file follows community recommendations. */
  title: 'llms.txt follows recommendations',
  /** Title of a Lighthouse audit that provides detail on the site's llms.txt file. Note: "llms.txt" is a canonical filename and should not be translated. This descriptive title is shown when the llms.txt file does not follow community recommendations. */
  failureTitle: 'llms.txt does not follow recommendations',
  /** Description of a Lighthouse audit that tells the user *why* they should have an llms.txt file. Note: "llms.txt" is a canonical filename and should not be translated. This is displayed after a user expands the section to see more. No character length limits. */
  description: 'If your llms.txt file does not follow recommendations, ' +
    'large language models may not be able to ' +
    'understand how you want your website to be crawled or used for training. The ' +
    '[llms.txt](https://llmstxt.org/) file should be a Markdown file starting with a single H1 header. ' +
    '[Learn more about the llms.txt audit](https://developer.chrome.com/docs/lighthouse/agentic-browsing/llms-txt).',
  /**
   * @description Label for the audit identifying that the request failed with a specific HTTP status code.
   * @example {500} statusCode
   * */
  displayValueHttpBadCode: 'Failed with HTTP status {statusCode}',
  /**
   * @description Explanatory message stating that there was a failure in an audit caused by Lighthouse not being able to download the llms.txt file for the site.  Note: "llms.txt" is a canonical filename and should not be translated.
   * @example {Timed out fetching resource} error
   * */
  explanationWithError: 'Fetch of llms.txt failed: {error}',
  /** Explanatory message stating that there was a failure in an audit caused by Lighthouse not being able to download the llms.txt file for the site.  Note: "llms.txt" is a canonical filename and should not be translated. */
  explanation: 'Fetch of llms.txt failed',
  /** Message indicating that the file is missing a required H1 header. */
  missingH1: 'File is missing a required H1 header (e.g., "# Title").',
  /** Message indicating that the H1 header is not the first element of the file. */
  misplacedH1: 'The H1 header must be the first element in the file.',
  /** Message indicating that the file contains more than one H1 header. */
  multipleH1: 'File contains multiple H1 headers, but only a single H1 header is allowed.',
  /** Message indicating that the blockquote summary is not placed directly after the H1 header. */
  misplacedBlockquote: 'The blockquote summary must be placed directly after the H1 header.',
  /** Message indicating that the file contains header levels other than H1 and H2. */
  invalidHeadingLevels:
    'File contains header levels other than H1 and H2 (e.g., "### Subsection").',
  /** Message indicating that the file is suspiciously short. */
  tooShort: 'File is suspiciously short.',
  /** Message indicating that the file is missing links. */
  missingLinks: 'File does not appear to contain any links.',
};

const str_ = i18n.createIcuMessageFn(import.meta.url, UIStrings);

/**
 * Classifies every non-blank line of markdown content. Lines inside fenced or
 * indented code blocks are treated as plain content so that headers or
 * blockquotes within them are not mistaken for document structure. Only ATX
 * headers ("# Title") are recognized, matching the format used by the
 * llms.txt spec.
 * @param {string} content
 * @return {Array<'h1'|'h2'|'h3plus'|'blockquote'|'other'>}
 */
function classifyMarkdownLines(content) {
  /** @type {Array<'h1'|'h2'|'h3plus'|'blockquote'|'other'>} */
  const lineTypes = [];
  /** @type {{char: string, length: number}|null} */
  let openFence = null;

  for (const line of content.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (openFence) {
      // A fence is only closed by the same marker character, at least as long
      // as the opening fence, with nothing else on the line.
      if (fenceMatch && fenceMatch[1][0] === openFence.char &&
          fenceMatch[1].length >= openFence.length && !fenceMatch[2].trim()) {
        openFence = null;
      }
      lineTypes.push('other');
      continue;
    }
    if (fenceMatch) {
      openFence = {char: fenceMatch[1][0], length: fenceMatch[1].length};
      lineTypes.push('other');
      continue;
    }
    if (!line.trim()) continue;

    // Lines indented with 4+ spaces (or a tab) are code blocks, so at most
    // 3 leading spaces may precede a header or blockquote marker.
    const headingMatch = /^ {0,3}(#{1,6})\s+\S/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      lineTypes.push(level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3plus');
    } else if (/^ {0,3}>/.test(line)) {
      lineTypes.push('blockquote');
    } else {
      lineTypes.push('other');
    }
  }

  return lineTypes;
}

class LlmsTxt extends Audit {
  /**
   * @return {LH.Audit.Meta}
   */
  static get meta() {
    return {
      id: 'llms-txt',
      title: str_(UIStrings.title),
      failureTitle: str_(UIStrings.failureTitle),
      description: str_(UIStrings.description),
      requiredArtifacts: ['LlmsTxt'],
    };
  }

  /**
   * @param {LH.Artifacts} artifacts
   * @return {LH.Audit.Product}
   */
  static audit(artifacts) {
    const {
      status,
      content,
      errorMessage,
    } = artifacts.LlmsTxt;

    if (errorMessage) {
      return {
        score: 0,
        explanation: str_(UIStrings.explanationWithError, {error: errorMessage}),
      };
    }

    if (!status) {
      return {
        score: 0,
        explanation: str_(UIStrings.explanation),
      };
    }

    if (status >= HTTP_SERVER_ERROR_CODE_LOW) {
      return {
        score: 0,
        displayValue: str_(UIStrings.displayValueHttpBadCode, {statusCode: status}),
      };
    } else if (status >= HTTP_CLIENT_ERROR_CODE_LOW) {
      return {
        score: 1,
        notApplicable: true,
      };
    }

    if (content === null) {
      throw new Error(`Status ${status} was valid, but content was null`);
    }

    const lineTypes = classifyMarkdownLines(content);
    const h1Count = lineTypes.filter(lineType => lineType === 'h1').length;
    const firstH1Index = lineTypes.indexOf('h1');
    const blockquoteIndex = lineTypes.indexOf('blockquote');

    const hasH1 = h1Count > 0;
    const hasMisplacedH1 = hasH1 && lineTypes[0] !== 'h1';
    // Blockquotes are legal content in the details section, so only a
    // blockquote appearing before the H1 title is safe to flag as misplaced.
    const hasMisplacedBlockquote = hasH1 &&
      blockquoteIndex !== -1 && blockquoteIndex < firstH1Index;
    const hasInvalidHeadingLevels = lineTypes.includes('h3plus');
    const hasLink = /\[.+\]\(.+\)/.test(content);
    const isTooShort = content.length < 50;

    const errors = [];
    if (!hasH1) errors.push(str_(UIStrings.missingH1));
    if (hasMisplacedH1) errors.push(str_(UIStrings.misplacedH1));
    if (h1Count > 1) errors.push(str_(UIStrings.multipleH1));
    if (hasMisplacedBlockquote) errors.push(str_(UIStrings.misplacedBlockquote));
    if (hasInvalidHeadingLevels) errors.push(str_(UIStrings.invalidHeadingLevels));
    if (!hasLink) errors.push(str_(UIStrings.missingLinks));
    if (isTooShort) errors.push(str_(UIStrings.tooShort));

    /** @type {LH.Audit.Details.Table['headings']} */
    const headings = [
      {key: 'message', valueType: 'text', label: 'Error'},
    ];

    const details = Audit.makeTableDetails(headings, errors.map(m => ({message: m})));

    return {
      score: Number(errors.length === 0),
      details: errors.length ? details : undefined,
    };
  }
}

export default LlmsTxt;
export {UIStrings};
