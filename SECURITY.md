# Security Policy

## Supported versions

Meet is developed on the `main` branch. Security fixes are applied to `main`; please run the latest version.

## Reporting a vulnerability

**Do not report security vulnerabilities through public issues, discussions or pull requests.**

Report them privately through GitHub: open the [Security tab](https://github.com/JoaoPedroSousaC/meet-selfhosted/security) of this repository and click **Report a vulnerability**.

Please include:

- The type of issue (for example authentication bypass, token leak, injection)
- The affected files, endpoints or configuration
- Steps to reproduce, and a proof of concept if you have one
- The impact you believe it has

You can expect an acknowledgement within a few days. Once the issue is confirmed, a fix will be prepared and you will be credited in the release notes unless you prefer to stay anonymous.

## Hardening your deployment

- Generate every secret in `infra/.env` with `openssl rand -hex 32` and never commit that file.
- The development admin account (`admin@mail.com`) has a public password: the seed refuses to create it in production, so always set `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
- Keep the Grafana port bound to loopback and reach it through an SSH tunnel.
- Keep the LiveKit server image and your host OS up to date.
