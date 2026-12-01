export function isPostGif(value?: string | null): boolean {
  return !!value && (/^image\/gif$/i.test(value) ||
    /\.gif(?:[?#]|$)|[&#]mime=image(?:%2f|\/)gif(?:&|$)/i.test(value));
}
