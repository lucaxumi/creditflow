# One-shot bootstrap. Pin official RustFS CLI artifacts for each platform.
# SHA-256 values: https://github.com/rustfs/rustfs-flake/blob/main/sources-cli.json (v0.1.36).
FROM alpine:3.22 AS download
ARG TARGETARCH
RUN apk add --no-cache ca-certificates curl && \
    case "$TARGETARCH" in \
      amd64) sum=4a8128911ccad4e7b481f26635a4cfd1ec064412210526e57ad2c748d356f3b7 ;; \
      arm64) sum=6e9dea7ac4f81562add9e1e31206ba6059d6f5929ad4ed924986223282b3aa9c ;; \
      *) echo "Unsupported storage CLI architecture: $TARGETARCH" >&2; exit 1 ;; \
    esac && \
    curl --fail --silent --show-error --location --retry 3 \
      "https://github.com/rustfs/cli/releases/download/v0.1.36/rustfs-cli-linux-${TARGETARCH}-v0.1.36.tar.gz" \
      --output /tmp/rc.tar.gz && \
    echo "$sum  /tmp/rc.tar.gz" | sha256sum -c - && \
    tar -xzf /tmp/rc.tar.gz -C /tmp rc && \
    chmod 0755 /tmp/rc

FROM alpine:3.22
COPY --from=download /tmp/rc /usr/local/bin/rc
RUN rc --version
