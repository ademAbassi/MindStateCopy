# ai/src/agents/finance_agent/services/token_optimizer.py
"""
Token Optimization Service for Finance Agent
Reduces token consumption through caching and smart prompt engineering.
"""
import hashlib
import json
from typing import Dict, Any, Optional
from datetime import datetime, timedelta
from ..utils.logger import log


class QueryCache:
    """In-memory cache for SQL queries to avoid regeneration."""
    
    def __init__(self, ttl_minutes: int = 60):
        self._cache: Dict[str, Dict[str, Any]] = {}
        self.ttl_minutes = ttl_minutes
    
    def _generate_key(self, kpi_description: str, file_id: int) -> str:
        """Generate cache key from KPI description and file_id."""
        text = f"{kpi_description.lower().strip()}_{file_id}"
        return hashlib.md5(text.encode()).hexdigest()
    
    def get(self, kpi_description: str, file_id: int) -> Optional[str]:
        """Get cached SQL query if available and not expired."""
        key = self._generate_key(kpi_description, file_id)
        
        if key in self._cache:
            entry = self._cache[key]
            created_at = entry['created_at']
            
            # Check if expired
            age = datetime.utcnow() - created_at
            if age < timedelta(minutes=self.ttl_minutes):
                log.info(f"✅ Cache HIT for KPI: {kpi_description[:50]}")
                return entry['sql_query']
            else:
                # Remove expired entry
                del self._cache[key]
                log.info(f"🕐 Cache EXPIRED for KPI: {kpi_description[:50]}")
        
        log.info(f"❌ Cache MISS for KPI: {kpi_description[:50]}")
        return None
    
    def set(self, kpi_description: str, file_id: int, sql_query: str):
        """Cache SQL query for future use."""
        key = self._generate_key(kpi_description, file_id)
        self._cache[key] = {
            'sql_query': sql_query,
            'created_at': datetime.utcnow(),
            'kpi_description': kpi_description,
            'file_id': file_id
        }
        log.info(f"💾 Cached SQL for KPI: {kpi_description[:50]}")
    
    def clear_expired(self):
        """Remove all expired cache entries."""
        now = datetime.utcnow()
        expired_keys = []
        
        for key, entry in self._cache.items():
            age = now - entry['created_at']
            if age >= timedelta(minutes=self.ttl_minutes):
                expired_keys.append(key)
        
        for key in expired_keys:
            del self._cache[key]
        
        if expired_keys:
            log.info(f"🧹 Cleared {len(expired_keys)} expired cache entries")
    
    def clear_all(self):
        """Clear entire cache."""
        count = len(self._cache)
        self._cache.clear()
        log.info(f"🗑️ Cleared all cache ({count} entries)")
    
    def stats(self) -> Dict[str, Any]:
        """Get cache statistics."""
        return {
            'total_entries': len(self._cache),
            'ttl_minutes': self.ttl_minutes,
            'oldest_entry': min(
                (e['created_at'] for e in self._cache.values()),
                default=None
            )
        }


class TokenUsageTracker:
    """Track and analyze token usage for cost optimization."""
    
    def __init__(self):
        self.usage_log = []
    
    def log_usage(
        self,
        operation: str,
        input_tokens: int,
        output_tokens: int,
        cached: bool = False,
        kpi_type: str = "unknown"
    ):
        """Log token usage for an operation."""
        entry = {
            'timestamp': datetime.utcnow().isoformat(),
            'operation': operation,
            'input_tokens': input_tokens,
            'output_tokens': output_tokens,
            'total_tokens': input_tokens + output_tokens,
            'cached': cached,
            'kpi_type': kpi_type
        }
        self.usage_log.append(entry)
        
        # Keep only last 1000 entries
        if len(self.usage_log) > 1000:
            self.usage_log = self.usage_log[-1000:]
        
        log.info(
            f"📊 Token Usage - {operation}: "
            f"in={input_tokens}, out={output_tokens}, "
            f"total={input_tokens + output_tokens}, cached={cached}"
        )
    
    def get_stats(self) -> Dict[str, Any]:
        """Get aggregated token usage statistics."""
        if not self.usage_log:
            return {
                'total_operations': 0,
                'total_tokens': 0,
                'cached_operations': 0,
                'avg_tokens_per_operation': 0
            }
        
        total_ops = len(self.usage_log)
        total_tokens = sum(e['total_tokens'] for e in self.usage_log)
        cached_ops = sum(1 for e in self.usage_log if e['cached'])
        
        by_type = {}
        for entry in self.usage_log:
            kpi_type = entry['kpi_type']
            if kpi_type not in by_type:
                by_type[kpi_type] = {
                    'count': 0,
                    'total_tokens': 0
                }
            by_type[kpi_type]['count'] += 1
            by_type[kpi_type]['total_tokens'] += entry['total_tokens']
        
        return {
            'total_operations': total_ops,
            'total_tokens': total_tokens,
            'cached_operations': cached_ops,
            'cache_hit_rate': cached_ops / total_ops if total_ops > 0 else 0,
            'avg_tokens_per_operation': total_tokens / total_ops if total_ops > 0 else 0,
            'by_type': by_type,
            'estimated_cost_usd': self._estimate_cost(total_tokens)
        }
    
    def _estimate_cost(self, total_tokens: int) -> float:
        """Estimate cost based on GPT-4o-mini pricing."""
        # GPT-4o-mini: $0.15/1M input, $0.60/1M output tokens
        # Simplified: assume 70% input, 30% output
        input_cost = (total_tokens * 0.7) * 0.15 / 1_000_000
        output_cost = (total_tokens * 0.3) * 0.60 / 1_000_000
        return round(input_cost + output_cost, 4)


# Global instances
_query_cache = QueryCache(ttl_minutes=60)
_token_tracker = TokenUsageTracker()


def get_query_cache() -> QueryCache:
    """Get global query cache instance."""
    return _query_cache


def get_token_tracker() -> TokenUsageTracker:
    """Get global token usage tracker."""
    return _token_tracker


def optimize_schema_description(full_schema: Dict[str, Any]) -> str:
    """
    Create a minimal schema description to reduce tokens.
    Only include essential columns.
    """
    essential_columns = [
        'transaction_date', 'amount', 'category', 
        'account', 'description', 'file_id'
    ]
    
    columns = full_schema.get('columns', [])
    filtered_columns = [
        col for col in columns 
        if col['name'] in essential_columns
    ]
    
    # Compact format
    col_list = ', '.join(
        f"{c['name']} ({c['type']})" 
        for c in filtered_columns
    )
    
    return f"Table: financial_records | Columns: {col_list}"


def create_minimal_sql_prompt(
    kpi_description: str,
    file_id: int,
    schema_compact: str
) -> str:
    """
    Create a token-optimized prompt for SQL generation.
    Removes verbose instructions, keeps only essentials.
    """
    return f"""Generate PostgreSQL SELECT query to calculate: {kpi_description}

Schema: {schema_compact}

Rules:
1. SELECT only, filter by file_id={file_id}
2. Use SUM, AVG, COUNT, GROUP BY as needed
3. No DROP/DELETE/UPDATE/INSERT
4. Return query only, no explanation

Query:"""


def should_use_custom_kpi(query: str, standard_kpis: list) -> bool:
    """
    Quickly determine if query needs custom KPI (avoid unnecessary LLM calls).
    
    Args:
        query: User's question
        standard_kpis: List of standard KPI keywords
        
    Returns:
        True if custom KPI likely needed
    """
    query_lower = query.lower()
    
    # Check for standard KPI keywords
    standard_keywords = [
        'total revenue', 'total expense', 'net profit', 
        'profit margin', 'ytd', 'mtd', 'top 5', 
        'top expense', 'average transaction', 'cash flow'
    ]
    
    for keyword in standard_keywords:
        if keyword in query_lower:
            return False  # Use standard KPI (no extra tokens)
    
    # Custom KPI indicators
    custom_indicators = [
        'burn rate', 'runway', 'growth', 'ratio',
        'month-over-month', 'mom', 'yoy', 'qoq',
        'customer acquisition', 'cac', 'ltv',
        'average by', 'breakdown by', 'compare',
        'trend', 'forecast'
    ]
    
    for indicator in custom_indicators:
        if indicator in query_lower:
            return True  # Definitely custom
    
    # Default: if query is complex or has specific filters
    complexity_indicators = ['where', 'above', 'below', 'between', 'last', 'past']
    for indicator in complexity_indicators:
        if indicator in query_lower:
            return True
    
    return False  # Default to standard
