"""Health check and monitoring endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import get_db
from app.monitoring.health_check import AlertManager, ErrorTracker, HealthMonitor, PerformanceMonitor
from app.monitoring.logger import get_logger

logger = get_logger(__name__)
router = APIRouter(prefix="/health", tags=["monitoring"])

# Global monitors
health_monitor = None
perf_monitor = PerformanceMonitor()
alert_manager = AlertManager()
error_tracker = ErrorTracker()


@router.get("/status")
async def get_status(db: AsyncSession = Depends(get_db)):
    """Get system health status."""
    
    global health_monitor
    
    if health_monitor is None:
        health_monitor = HealthMonitor(db)
    
    health_status = await health_monitor.perform_health_check()
    
    # Check for alerts
    alerts = await alert_manager.check_for_alerts(health_status)
    
    return {
        "status": health_status["status"],
        "timestamp": health_status["timestamp"],
        "uptime_seconds": health_status["uptime_seconds"],
        "checks": health_status["checks"],
        "alerts": alerts,
        "error_summary": await error_tracker.get_error_summary()
    }


@router.get("/uptime")
async def get_uptime(db: AsyncSession = Depends(get_db)):
    """Get system uptime."""
    
    global health_monitor
    
    if health_monitor is None:
        health_monitor = HealthMonitor(db)
    
    uptime = await health_monitor.get_uptime()
    
    hours = int(uptime // 3600)
    minutes = int((uptime % 3600) // 60)
    seconds = int(uptime % 60)
    
    return {
        "uptime_seconds": uptime,
        "uptime_formatted": f"{hours}h {minutes}m {seconds}s"
    }


@router.get("/metrics")
async def get_performance_metrics():
    """Get performance metrics."""
    
    perf_stats = await perf_monitor.get_performance_stats()
    
    return {
        "performance": perf_stats,
        "request_count": perf_stats["request_count"]
    }


@router.get("/alerts")
async def get_recent_alerts(limit: int = 10):
    """Get recent alerts."""
    
    alerts = await alert_manager.get_recent_alerts(limit)
    
    return {
        "alerts": alerts,
        "total": len(alerts)
    }


@router.get("/errors")
async def get_error_summary(hours: int = 24):
    """Get error summary."""
    
    summary = await error_tracker.get_error_summary()
    history = await error_tracker.get_error_history(hours)
    
    return {
        "summary": summary,
        "history_count": len(history),
        "period_hours": hours
    }


@router.get("/ready")
async def readiness_probe(db: AsyncSession = Depends(get_db)):
    """Kubernetes readiness probe."""
    
    try:
        # Check database
        from sqlalchemy import text
        await db.execute(text("SELECT 1"))
        
        return {"status": "ready"}
    
    except Exception as e:
        logger.error(f"Readiness check failed: {e}")
        return {"status": "not_ready", "error": str(e)}


@router.get("/live")
async def liveness_probe():
    """Kubernetes liveness probe."""
    
    return {"status": "alive"}
