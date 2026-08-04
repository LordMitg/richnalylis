"""
Health check and monitoring system for backend services.
Tracks system health, performance metrics, and alerts.
"""

import time
from datetime import datetime, timedelta
from typing import Dict, List
import psutil

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import HealthCheckLog
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


class HealthMonitor:
    """Monitor system health and performance."""

    def __init__(self, db: AsyncSession):
        """Initialize health monitor."""
        self.db = db
        self.start_time = datetime.utcnow()
        logger.info("HealthMonitor initialized")

    async def perform_health_check(self) -> Dict:
        """
        Perform comprehensive health check.
        
        Returns:
            Health status and metrics
        """
        
        health_status = {
            "timestamp": datetime.utcnow().isoformat(),
            "status": "healthy",
            "uptime_seconds": (datetime.utcnow() - self.start_time).total_seconds(),
            "checks": {}
        }
        
        # Database check
        try:
            result = await self.db.execute(select(1))
            health_status["checks"]["database"] = {
                "status": "ok",
                "timestamp": datetime.utcnow().isoformat()
            }
        except Exception as e:
            health_status["checks"]["database"] = {
                "status": "error",
                "error": str(e),
                "timestamp": datetime.utcnow().isoformat()
            }
            health_status["status"] = "unhealthy"
        
        # Memory check
        memory = psutil.virtual_memory()
        health_status["checks"]["memory"] = {
            "status": "ok" if memory.percent < 80 else "warning",
            "percent_used": memory.percent,
            "available_mb": memory.available / 1024 / 1024,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        # CPU check
        cpu_percent = psutil.cpu_percent(interval=1)
        health_status["checks"]["cpu"] = {
            "status": "ok" if cpu_percent < 80 else "warning",
            "percent_used": cpu_percent,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        # Disk check
        disk = psutil.disk_usage('/')
        health_status["checks"]["disk"] = {
            "status": "ok" if disk.percent < 80 else "warning",
            "percent_used": disk.percent,
            "free_gb": disk.free / 1024 / 1024 / 1024,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        # Log health check
        log = HealthCheckLog(
            check_time=datetime.utcnow(),
            status=health_status["status"],
            uptime_seconds=health_status["uptime_seconds"],
            memory_percent=memory.percent,
            cpu_percent=cpu_percent,
            disk_percent=disk.percent,
            details=health_status
        )
        
        self.db.add(log)
        await self.db.flush()
        
        logger.info("Health check completed", extra=health_status)
        
        return health_status

    async def get_uptime(self) -> float:
        """Get system uptime in seconds."""
        return (datetime.utcnow() - self.start_time).total_seconds()

    async def get_metrics_history(self, hours: int = 24) -> List[Dict]:
        """Get health metrics history."""
        
        threshold = datetime.utcnow() - timedelta(hours=hours)
        
        stmt = select(HealthCheckLog).where(
            HealthCheckLog.check_time >= threshold
        ).order_by(HealthCheckLog.check_time.desc())
        
        result = await self.db.execute(stmt)
        logs = result.scalars().all()
        
        return [
            {
                "timestamp": log.check_time.isoformat(),
                "status": log.status,
                "uptime": log.uptime_seconds,
                "memory_percent": float(log.memory_percent),
                "cpu_percent": float(log.cpu_percent),
                "disk_percent": float(log.disk_percent)
            }
            for log in logs
        ]


class PerformanceMonitor:
    """Monitor API performance and latency."""

    def __init__(self):
        """Initialize performance monitor."""
        self.request_times: List[float] = []
        self.max_history = 1000
        logger.info("PerformanceMonitor initialized")

    async def record_request_time(self, endpoint: str, duration_ms: float):
        """Record API request timing."""
        
        self.request_times.append(duration_ms)
        
        # Keep only last 1000 requests
        if len(self.request_times) > self.max_history:
            self.request_times = self.request_times[-self.max_history:]
        
        logger.debug(
            "Request timing recorded",
            extra={
                "endpoint": endpoint,
                "duration_ms": round(duration_ms, 2)
            }
        )

    async def get_performance_stats(self) -> Dict:
        """Get performance statistics."""
        
        if not self.request_times:
            return {
                "request_count": 0,
                "avg_latency_ms": 0,
                "p50_latency_ms": 0,
                "p95_latency_ms": 0,
                "p99_latency_ms": 0,
                "max_latency_ms": 0
            }
        
        import numpy as np
        times = np.array(self.request_times)
        
        stats = {
            "request_count": len(times),
            "avg_latency_ms": float(np.mean(times)),
            "p50_latency_ms": float(np.percentile(times, 50)),
            "p95_latency_ms": float(np.percentile(times, 95)),
            "p99_latency_ms": float(np.percentile(times, 99)),
            "max_latency_ms": float(np.max(times)),
            "min_latency_ms": float(np.min(times))
        }
        
        logger.info("Performance stats calculated", extra=stats)
        
        return stats


class AlertManager:
    """Manage system alerts and notifications."""

    def __init__(self):
        """Initialize alert manager."""
        self.alerts: List[Dict] = []
        self.alert_thresholds = {
            "memory_percent": 85,
            "cpu_percent": 85,
            "disk_percent": 90,
            "error_rate": 0.05
        }
        logger.info("AlertManager initialized", extra=self.alert_thresholds)

    async def check_for_alerts(self, health_status: Dict) -> List[Dict]:
        """Check health status for alerts."""
        
        new_alerts = []
        
        for check_name, check_data in health_status["checks"].items():
            if check_data.get("status") in ["warning", "error"]:
                alert = {
                    "check": check_name,
                    "severity": "critical" if check_data["status"] == "error" else "warning",
                    "message": f"{check_name} is in {check_data['status']} state",
                    "timestamp": datetime.utcnow().isoformat(),
                    "details": check_data
                }
                new_alerts.append(alert)
                self.alerts.append(alert)
                
                logger.warning(
                    "Alert triggered",
                    extra={"check": check_name, "severity": alert["severity"]}
                )
        
        # Keep last 100 alerts
        self.alerts = self.alerts[-100:]
        
        return new_alerts

    async def get_recent_alerts(self, limit: int = 10) -> List[Dict]:
        """Get recent alerts."""
        return self.alerts[-limit:]

    async def clear_alerts(self):
        """Clear alert history."""
        self.alerts = []
        logger.info("Alert history cleared")


class ErrorTracker:
    """Track and analyze errors."""

    def __init__(self):
        """Initialize error tracker."""
        self.errors: List[Dict] = []
        self.error_counts = {}
        logger.info("ErrorTracker initialized")

    async def record_error(
        self,
        error_type: str,
        endpoint: str,
        error_message: str,
        stack_trace: str = None
    ):
        """Record error occurrence."""
        
        error_record = {
            "error_type": error_type,
            "endpoint": endpoint,
            "message": error_message,
            "stack_trace": stack_trace,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        self.errors.append(error_record)
        
        # Track error counts
        key = f"{error_type}_{endpoint}"
        self.error_counts[key] = self.error_counts.get(key, 0) + 1
        
        # Keep last 500 errors
        self.errors = self.errors[-500:]
        
        logger.error(
            "Error recorded",
            extra={
                "error_type": error_type,
                "endpoint": endpoint,
                "total_of_type": self.error_counts[key]
            }
        )

    async def get_error_summary(self) -> Dict:
        """Get error summary."""
        
        total_errors = len(self.errors)
        
        # Group by type
        errors_by_type = {}
        for error in self.errors:
            error_type = error["error_type"]
            errors_by_type[error_type] = errors_by_type.get(error_type, 0) + 1
        
        return {
            "total_errors": total_errors,
            "errors_by_type": errors_by_type,
            "error_rate": total_errors / max(1000, total_errors + 10000),
            "recent_errors": self.errors[-5:] if self.errors else []
        }

    async def get_error_history(self, hours: int = 24) -> List[Dict]:
        """Get error history for period."""
        
        threshold = datetime.utcnow() - timedelta(hours=hours)
        threshold_iso = threshold.isoformat()
        
        return [
            e for e in self.errors
            if e["timestamp"] >= threshold_iso
        ]
