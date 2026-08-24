#!/usr/bin/env bash
# =============================================================================
# WAVE-cloud 数据库备份脚本
#
# 用法:
#   bash scripts/backup-db.sh                           # 备份到默认目录
#   bash scripts/backup-db.sh /path/to/backups           # 指定备份目录
#   bash scripts/backup-db.sh /path/to/backups 30        # 保留 30 天
#
# 支持 SQLite / PostgreSQL / MySQL，自动检测 DATABASE_URL
# 建议通过 cron 定期执行:
#   0 2 * * * /path/to/WAVE-cloud/scripts/backup-db.sh >> /var/log/wave-backup.log 2>&1
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# 加载 .env 文件（仓库根目录）
if [ -f "$REPO_ROOT/.env" ]; then
    set -a
    # shellcheck disable=SC1091
    source "$REPO_ROOT/.env"
    set +a
fi

BACKUP_DIR="${1:-$REPO_ROOT/backend/data/backups}"
RETENTION_DAYS="${2:-30}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$BACKUP_DIR"

# ── 检测数据库类型 ──
DB_URL="${DATABASE_URL:-sqlite:///backend/data/app.db}"

if [[ "$DB_URL" == sqlite* ]]; then
    # ── SQLite 备份 ──
    DB_PATH="${DB_URL#sqlite:///}"
    # 处理相对路径 → 绝对路径
    if [[ "$DB_PATH" != /* ]]; then
        DB_PATH="$REPO_ROOT/$DB_PATH"
    fi

    if [ ! -f "$DB_PATH" ]; then
        echo "[ERROR] SQLite database not found: $DB_PATH"
        exit 1
    fi

    BACKUP_FILE="$BACKUP_DIR/wave-sqlite-${TIMESTAMP}.db.gz"
    echo "[INFO] Backing up SQLite: $DB_PATH → $BACKUP_FILE"
    sqlite3 "$DB_PATH" ".backup /dev/stdout" | gzip > "$BACKUP_FILE"
    echo "[OK] Backup complete: $(du -h "$BACKUP_FILE" | cut -f1)"

elif [[ "$DB_URL" == postgresql* ]]; then
    # ── PostgreSQL 备份 ──
    BACKUP_FILE="$BACKUP_DIR/wave-pg-${TIMESTAMP}.sql.gz"
    echo "[INFO] Backing up PostgreSQL → $BACKUP_FILE"
    PGPASSWORD="${PGPASSWORD:-}" pg_dump "$DB_URL" | gzip > "$BACKUP_FILE"
    echo "[OK] Backup complete: $(du -h "$BACKUP_FILE" | cut -f1)"

elif [[ "$DB_URL" == mysql* ]]; then
    # ── MySQL/GaussDB 备份 ──
    BACKUP_FILE="$BACKUP_DIR/wave-mysql-${TIMESTAMP}.sql.gz"
    echo "[INFO] Backing up MySQL → $BACKUP_FILE"
    # 解析 DATABASE_URL: mysql+pymysql://user:pass@host:3306/dbname
    MYSQL_URL="${DB_URL#*://}"          # user:pass@host:3306/dbname
    MYSQL_USER="${MYSQL_URL%%:*}"       # user
    MYSQL_REST="${MYSQL_URL#*:}"        # pass@host:3306/dbname
    MYSQL_PASS="${MYSQL_REST%%@*}"      # pass
    MYSQL_REST="${MYSQL_REST#*@}"       # host:3306/dbname
    MYSQL_HOST="${MYSQL_REST%%:*}"      # host
    MYSQL_REST="${MYSQL_REST#*:}"       # 3306/dbname
    MYSQL_PORT="${MYSQL_REST%%/*}"      # 3306
    MYSQL_DB="${MYSQL_REST#*/}"         # dbname
    MYSQL_DB="${MYSQL_DB%%\?*}"         # strip query params

    mysqldump \
        -h "$MYSQL_HOST" -P "$MYSQL_PORT" \
        -u "$MYSQL_USER" -p"$MYSQL_PASS" \
        --single-transaction --routines --triggers \
        "$MYSQL_DB" | gzip > "$BACKUP_FILE"
    echo "[OK] Backup complete: $(du -h "$BACKUP_FILE" | cut -f1)"

else
    echo "[ERROR] Unsupported database URL: $DB_URL"
    exit 1
fi

# ── 清理过期备份 ──
DELETED=$(find "$BACKUP_DIR" -name "wave-*" -mtime "+${RETENTION_DAYS}" -delete -print 2>/dev/null | wc -l)
if [ "$DELETED" -gt 0 ]; then
    echo "[INFO] Cleaned up $DELETED expired backup(s) (>${RETENTION_DAYS} days)"
fi

echo "[INFO] Backup directory: $BACKUP_DIR ($(ls "$BACKUP_DIR" | wc -l) files)"
