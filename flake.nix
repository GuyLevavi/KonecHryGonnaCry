{
  description = "Konec Hry - Gonna cry? A LAN battle royale curve game built on Curvytron";

  # A channel tarball instead of github:NixOS/nixpkgs, so it also works where the GitHub API is rate limited
  inputs.nixpkgs.url = "https://channels.nixos.org/nixos-25.11/nixexprs.tar.xz";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAll = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = forAll (pkgs:
        let
          nodejs = pkgs.nodejs_22;
          app = pkgs.buildNpmPackage {
            pname = "konec-hry";
            version = "1.2.0";
            src = pkgs.lib.cleanSourceWith {
              src = ./.;
              filter = path: type:
                let base = baseNameOf path; in
                !(builtins.elem base [ "node_modules" "npm-cache" "dist" "bin" "result" ".git" ]);
            };
            inherit nodejs;
            npmDepsHash = "sha256-d0H05+TGEmrQEMg/f1UCYzpBxSWZ2r57q9wSGgmg3ac=";
            npmBuildScript = "build";
            # No install scripts: the optional "usage" package would try to compile a native addon.
            # esbuild and rollup ship prebuilt binaries as optional packages and don't need them.
            npmFlags = [ "--ignore-scripts" "--no-audit" "--no-fund" ];
            doCheck = true;
            checkPhase = ''
              runHook preCheck
              npm test
              runHook postCheck
            '';
            installPhase = ''
              runHook preInstall
              npm prune --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund
              mkdir -p $out/share/konec-hry $out/bin
              cp -r bin web node_modules package.json LICENSE $out/share/konec-hry/
              cp config.json.sample $out/share/konec-hry/config.json
              # The server serves ./web relative to the working directory
              makeWrapper ${nodejs}/bin/node $out/bin/konec-hry \
                --chdir $out/share/konec-hry \
                --add-flags $out/share/konec-hry/bin/curvytron.cjs
              runHook postInstall
            '';
            meta = {
              description = "Konec Hry LAN server (open http://localhost:8020)";
              license = pkgs.lib.licenses.mit;
              mainProgram = "konec-hry";
            };
          };
        in
        { default = app; konec-hry = app; });

      apps = forAll (pkgs: {
        default = {
          type = "app";
          program = "${self.packages.${pkgs.system}.default}/bin/konec-hry";
        };
      });

      devShells = forAll (pkgs: {
        default = pkgs.mkShell {
          packages = [ pkgs.nodejs_22 pkgs.gnumake pkgs.zip ];
          shellHook = ''
            echo "Konec Hry dev shell: npm ci && npm run build && npm test && npm start"
          '';
        };
      });
    };
}
