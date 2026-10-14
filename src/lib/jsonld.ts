/**
 * JSON for a <script type="application/ld+json"> tag. Plain JSON.stringify is not enough there: a value containing
 * "</script>" would close the tag and run whatever follows. "<" and the two line-separator characters are escaped.
 */
export const jsonLd = (value: unknown) =>
  JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
