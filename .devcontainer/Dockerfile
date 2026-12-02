FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PHP_VERSION=8.4 \
    NODE_MAJOR=22

# Basic tools
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    wget \
    gnupg \
    lsb-release \
    git \
    unzip \
    sudo \
    procps \
    less \
    jq \
    sqlite3 \
    && rm -rf /var/lib/apt/lists/*

# PHP 8.4 from Sury's repository
RUN wget -O /etc/apt/trusted.gpg.d/php.gpg https://packages.sury.org/php/apt.gpg \
    && echo "deb https://packages.sury.org/php/ $(lsb_release -sc) main" > /etc/apt/sources.list.d/php.list

# Node.js 22 from NodeSource
RUN mkdir -p /etc/apt/keyrings \
    && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
    && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" > /etc/apt/sources.list.d/nodesource.list

# PHP 8.4 + extensions
RUN apt-get update && apt-get install -y \
    php${PHP_VERSION}-cli \
    php${PHP_VERSION}-common \
    php${PHP_VERSION}-curl \
    php${PHP_VERSION}-mbstring \
    php${PHP_VERSION}-xml \
    php${PHP_VERSION}-zip \
    php${PHP_VERSION}-bcmath \
    php${PHP_VERSION}-intl \
    php${PHP_VERSION}-mysql \
    php${PHP_VERSION}-pgsql \
    php${PHP_VERSION}-sqlite3 \
    php${PHP_VERSION}-redis \
    php${PHP_VERSION}-gd \
    php${PHP_VERSION}-opcache \
    php${PHP_VERSION}-xdebug \
    && rm -rf /var/lib/apt/lists/*

# Node.js
RUN apt-get update && apt-get install -y nodejs \
    && rm -rf /var/lib/apt/lists/*

# Composer
RUN curl -sS https://getcomposer.org/installer | php -- --install-dir=/usr/local/bin --filename=composer

# Local PostgreSQL (Debian's, 15) for `composer test:pgsql` -- production and CI run Postgres.
# Started on every container start by .devcontainer/start-postgres.sh; data is not kept
# across rebuilds.
RUN apt-get update && apt-get install -y --no-install-recommends \
    postgresql \
    postgresql-client \
    && rm -rf /var/lib/apt/lists/*

# Chromium's system libraries and fonts for Playwright (the list `npx playwright install-deps
# chromium` uses on Debian 12). The browser itself is downloaded by postCreateCommand.
RUN apt-get update && apt-get install -y --no-install-recommends \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libatspi2.0-0 \
    libcairo2 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgbm1 \
    libglib2.0-0 \
    libnspr4 \
    libnss3 \
    libpango-1.0-0 \
    libx11-6 \
    libxcb1 \
    libxcomposite1 \
    libxdamage1 \
    libxext6 \
    libxfixes3 \
    libxkbcommon0 \
    libxrandr2 \
    xvfb \
    fonts-noto-color-emoji \
    fonts-unifont \
    libfontconfig1 \
    libfreetype6 \
    xfonts-scalable \
    fonts-liberation \
    fonts-ipafont-gothic \
    fonts-wqy-zenhei \
    fonts-tlwg-loma-otf \
    fonts-freefont-ttf \
    && rm -rf /var/lib/apt/lists/*

# Non-root user
ARG USERNAME=vscode
ARG USER_UID=1000
ARG USER_GID=$USER_UID

RUN groupadd --gid $USER_GID $USERNAME \
    && useradd --uid $USER_UID --gid $USER_GID -m $USERNAME -s /bin/bash \
    && echo $USERNAME ALL=\(root\) NOPASSWD:ALL > /etc/sudoers.d/$USERNAME \
    && chmod 0440 /etc/sudoers.d/$USERNAME

# PHP configuration
RUN echo "memory_limit = 512M" >> /etc/php/${PHP_VERSION}/cli/php.ini \
    && echo "upload_max_filesize = 64M" >> /etc/php/${PHP_VERSION}/cli/php.ini \
    && echo "post_max_size = 64M" >> /etc/php/${PHP_VERSION}/cli/php.ini

# Xdebug is installed but OFF by default: in its default `develop` mode it made
# every API request (served by `php artisan serve`, i.e. the CLI SAPI) 3-4x
# slower. Turn it on per command with `XDEBUG_MODE=debug php artisan ...`.
RUN { \
      echo "xdebug.mode=off"; \
      echo "xdebug.start_with_request=trigger"; \
      echo "xdebug.client_host=localhost"; \
      echo "xdebug.client_port=9003"; \
    } > /etc/php/${PHP_VERSION}/cli/conf.d/99-xdebug-off.ini

# Claude Code is installed by the official devcontainer feature
# (ghcr.io/anthropics/devcontainer-features/claude-code) in devcontainer.json, on top of this image.

USER $USERNAME
WORKDIR /workspaces

RUN php --version && node --version && npm --version && composer --version && psql --version
