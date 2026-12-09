FROM node:24-bookworm-slim

ARG ZIG_VERSION=0.14.0
ARG OILS_VERSION=0.38.0

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    g++ \
    make \
    tar \
    xz-utils \
  && rm -rf /var/lib/apt/lists/*

# Install Zig for aarch64-linux-musl cross-compilation
RUN curl -fsSL "https://ziglang.org/download/${ZIG_VERSION}/zig-linux-x86_64-${ZIG_VERSION}.tar.xz" \
  | tar -xJ -C /opt \
  && ln -s "/opt/zig-linux-x86_64-${ZIG_VERSION}/zig" /usr/local/bin/zig

# Install Oils (ysh / osh) so CI scripts can run in YSH
RUN curl -fsSL "https://oils.pub/download/oils-for-unix-${OILS_VERSION}.tar.gz" \
  | tar -xz -C /tmp \
  && cd "/tmp/oils-for-unix-${OILS_VERSION}" \
  && ./configure --without-readline --without-systemtap-sdt \
  && _build/oils.sh --without-readline --variant opt \
  && ./install \
  && rm -rf "/tmp/oils-for-unix-${OILS_VERSION}"

WORKDIR /workspace
