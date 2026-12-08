{ pkgs, ... }:

{
  # Node.js 26 or later is required: the project runs TypeScript directly and uses Temporal.
  languages.javascript = {
    enable = true;
    package = pkgs.nodejs_26;
    npm.enable = true;
    npm.install.enable = true;
  };

  languages.typescript.enable = true;

  packages = [
    # Used by editors and the Claude Code TypeScript LSP plugin.
    pkgs.typescript-language-server
    pkgs.git
    # Cloudflare's CLI, for testing a Worker relay and Cloudflare Pages.
    pkgs.wrangler
  ];

  enterTest = ''
    npm run check
  '';
}
