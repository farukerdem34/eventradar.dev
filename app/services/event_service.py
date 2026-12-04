from pathlib import Path

from sqlalchemy import or_
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from typing import List, Optional
from datetime import datetime
from ..models.event import Event
from ..models.tag import Tag
from ..core.config import settings
from ..schemas.event import EventCreate, EventUpdate
from . import image_pipeline
from .location_normalizer import normalize_location
from .event_lifecycle import history_event_filter, visible_event_filter
from .tag_service import classify_event
from ..utils.event_dates import local_now


class EventService:
    def __init__(self, db: Session):
        self.db = db

    def _classify_and_card(self, event: Event) -> None:
        """Give a hand-written event the tags and card the scraper path gives it.

        Both depend only on the event's own fields, so they are recomputed on
        every create/update. A card that cannot be drawn keeps the previous one.
        """
        names = classify_event(str(event.title), event.description)  # type: ignore[arg-type]
        found = {str(t.name): t for t in self.db.query(Tag).filter(Tag.name.in_(names))}
        event.tags = [found[n] for n in names if n in found]
        card = image_pipeline.ensure_card(
            str(event.title),
            event.date,  # type: ignore[arg-type]
            event.location,  # type: ignore[arg-type]
            str(event.source),
            Path(settings.thumbnail_dir),
            settings.thumbnail_public_prefix,
        )
        if card:
            event.thumbnail_url = card  # type: ignore[assignment]

    def get_events(
        self,
        active_only: bool = True,
        tags: list[str] | None = None,
        offset: int = 0,
        limit: int | None = None,
        include_hidden: bool = True,
    ) -> List[Event]:
        """Get all events, optionally filtered by active status and/or tag names."""
        query = self.db.query(Event)
        if active_only:
            query = query.filter(*visible_event_filter())
        elif not include_hidden:
            query = query.filter(history_event_filter())
        if tags:
            query = query.filter(Event.tags.any(Tag.name.in_(tags)))
        query = query.order_by(Event.date.desc(), Event.id.desc()).offset(offset)
        if limit is not None:
            query = query.limit(limit)
        return query.all()

    def get_event_by_id(self, event_id: int) -> Optional[Event]:
        """Get event by ID"""
        return self.db.query(Event).filter(Event.id == event_id).first()

    def get_public_event_by_id(
        self, event_id: int, include_past: bool = False
    ) -> Optional[Event]:
        """Return only an event that is currently visible to public callers."""
        query = self.db.query(Event).filter(Event.id == event_id)
        if include_past:
            query = query.filter(history_event_filter())
        else:
            query = query.filter(*visible_event_filter())
        return query.first()

    def create_event(self, event_data: EventCreate) -> Event:
        """Create a new event"""
        try:
            date_val = event_data.date
            db_event = Event(
                title=event_data.title,
                description=event_data.description,
                date=date_val,
                application_deadline=event_data.application_deadline,
                location=normalize_location(event_data.location),
                url=str(event_data.url),
                image_url=str(event_data.image_url) if event_data.image_url else None,
                source=event_data.source,
                sources=[event_data.source],
                is_active=event_data.is_active,
                deactivation_reason=None if event_data.is_active else "manual",
                scraped_at=local_now(),
            )
            self.db.add(db_event)
            self._classify_and_card(db_event)
            self.db.commit()
            self.db.refresh(db_event)
            return db_event
        except IntegrityError:
            self.db.rollback()
            raise ValueError("Event with this URL already exists")

    def update_event(self, event_id: int, event_data: EventUpdate) -> Optional[Event]:
        """Update an existing event"""
        db_event = self.get_event_by_id(event_id)
        if not db_event:
            return None
        try:
            update_data = event_data.model_dump(exclude_unset=True)
            if (
                "is_active" in update_data
                and update_data["is_active"] != db_event.is_active
            ):
                db_event.deactivation_reason = None if update_data["is_active"] else "manual"  # type: ignore[assignment]
            for field, value in update_data.items():
                if field == "location":
                    setattr(db_event, field, normalize_location(value))
                elif field == "url" and value:
                    setattr(db_event, field, str(value))
                elif field == "image_url" and value:
                    setattr(db_event, field, str(value))
                else:
                    setattr(db_event, field, value)
            db_event.scraped_at = local_now()  # type: ignore[assignment]
            self._classify_and_card(db_event)
            self.db.commit()
            self.db.refresh(db_event)
            return db_event
        except IntegrityError:
            self.db.rollback()
            raise ValueError("Event with this URL already exists")

    def delete_event(self, event_id: int) -> bool:
        """Delete an event"""
        db_event = self.get_event_by_id(event_id)
        if not db_event:
            return False

        self.db.delete(db_event)
        self.db.commit()
        return True

    def get_total_active_events(self, tags: list[str] | None = None) -> int:
        """Get count of active events"""
        return self.get_event_count(active_only=True, tags=tags)

    def get_event_count(
        self,
        active_only: bool = True,
        tags: list[str] | None = None,
        include_hidden: bool = True,
    ) -> int:
        query = self.db.query(Event)
        if active_only:
            query = query.filter(*visible_event_filter())
        elif not include_hidden:
            query = query.filter(history_event_filter())
        if tags:
            query = query.filter(Event.tags.any(Tag.name.in_(tags)))
        return query.count()

    def get_last_updated_event(self) -> Optional[Event]:
        """Get the most recently updated event"""
        return self.db.query(Event).order_by(Event.scraped_at.desc()).first()

    def search_events(
        self,
        query: str,
        active_only: bool = True,
        tags: list[str] | None = None,
        offset: int = 0,
        limit: int = 50,
    ) -> tuple[List[Event], int]:
        """Search events by KQL query. Returns (events, total_count).

        Supports:
        - Field queries: title:, description:, location:, tags:, source:, free:, tech:
        - Boolean operators: AND, OR, NOT (with precedence: NOT > AND > OR)
        - Parentheses for grouping
        - Range queries for date: >, <, >=, <=
        - Wildcard (*) and quoted strings
        - Free text search (matches title, description, location)
        """
        from sqlalchemy import and_, or_, not_
        from datetime import datetime as dt
        from ..utils.topic_policy import is_technical_event

        base_query = self.db.query(Event)

        # Check if query contains explicit date range filter
        has_date_range = self._has_date_range_filter(query)

        if active_only and not has_date_range:
            # Apply visible_event_filter only when no explicit date filter
            base_query = base_query.filter(*visible_event_filter())
        elif active_only and has_date_range:
            # With explicit date filter, only filter by is_active (not by date)
            base_query = base_query.filter(Event.is_active.is_(True))

        # Filter by tags if provided (URL param, not KQL)
        if tags:
            base_query = base_query.filter(Event.tags.any(Tag.name.in_(tags)))

        # Parse KQL query into SQLAlchemy conditions and Python filters
        sql_condition, python_filters = self._parse_kql_to_sql(query)

        if sql_condition is not None:
            base_query = base_query.filter(sql_condition)

        # Get total count (we need to apply Python filters for accurate count)
        # First get all matching IDs from SQL, then filter in Python
        if python_filters:
            # For count with Python filters, we need to fetch and filter
            candidate_ids = [e.id for e in base_query.with_entities(Event.id).all()]
            filtered_ids = self._apply_python_filters(candidate_ids, python_filters)
            total_count = len(filtered_ids)
            # Apply pagination on filtered IDs
            paginated_ids = filtered_ids[offset:offset + limit]
            if paginated_ids:
                events = base_query.filter(Event.id.in_(paginated_ids)).all()
                # Maintain order by date desc, id desc
                events.sort(key=lambda e: (e.date or dt.min, e.id), reverse=True)
            else:
                events = []
        else:
            total_count = base_query.count()
            events = (
                base_query
                .order_by(Event.date.desc(), Event.id.desc())
                .offset(offset)
                .limit(limit)
                .all()
            )

        return events, total_count

    def _has_date_range_filter(self, query: str) -> bool:
        """Check if query contains explicit date range filter (date >, <, >=, <=)."""
        import re
        # Match patterns like: date > 2024-01-01, date < 2025-01-01, date >=, date <=
        pattern = r'\bdate\s*[<>]=?\s*\d{4}-\d{2}-\d{2}\b'
        return bool(re.search(pattern, query, re.IGNORECASE))

    def _apply_python_filters(self, event_ids: list[int], python_filters: list[tuple]) -> list[int]:
        """Apply Python-level filters to event IDs."""
        if not event_ids:
            return []

        from ..utils.topic_policy import is_technical_event

        # Fetch events for filtering
        events = self.db.query(Event).filter(Event.id.in_(event_ids)).all()
        event_map = {e.id: e for e in events}

        filtered_ids = []
        for event_id in event_ids:
            event = event_map.get(event_id)
            if not event:
                continue

            matches = True
            for filter_type, filter_value in python_filters:
                if filter_type == 'tech':
                    is_tech = is_technical_event(event.title, event.description, event.source)
                    if filter_value != is_tech:
                        matches = False
                        break

            if matches:
                filtered_ids.append(event_id)

        return filtered_ids

    def _parse_kql_to_sql(self, query: str):
        """Parse KQL query string into a SQLAlchemy condition and Python filters.

        Returns:
            tuple: (sql_condition, python_filters)
            - sql_condition: SQLAlchemy condition or None
            - python_filters: list of (filter_type, filter_value) tuples
        """
        import re
        from sqlalchemy import and_, or_, not_
        from datetime import datetime as dt
        from ..utils.topic_policy import is_technical_event

        # Tokenize the query
        tokens = self._tokenize_kql(query)
        if not tokens:
            return None, []

        # Parse tokens into AST
        ast = self._parse_kql_ast(tokens)
        if ast is None:
            return None, []

        # Convert AST to SQLAlchemy condition and collect Python filters
        return self._ast_to_sql(ast)

    def _tokenize_kql(self, query: str) -> list[dict]:
        """Tokenize KQL query into tokens."""
        import re
        tokens = []
        pos = 0
        length = len(query)

        while pos < length:
            # Skip whitespace
            while pos < length and query[pos].isspace():
                pos += 1
            if pos >= length:
                break

            start = pos
            char = query[pos]

            # Parentheses
            if char == '(':
                tokens.append({'type': 'LPAREN', 'value': '(', 'pos': start})
                pos += 1
                continue
            if char == ')':
                tokens.append({'type': 'RPAREN', 'value': ')', 'pos': start})
                pos += 1
                continue

            # Colon
            if char == ':':
                tokens.append({'type': 'COLON', 'value': ':', 'pos': start})
                pos += 1
                continue

            # Comparison operators (<, >, <=, >=)
            if char in ('<', '>'):
                if pos + 1 < length and query[pos + 1] == '=':
                    tokens.append({'type': 'COMPARISON', 'value': char + '=', 'pos': start})
                    pos += 2
                else:
                    tokens.append({'type': 'COMPARISON', 'value': char, 'pos': start})
                    pos += 1
                continue

            # Quoted string
            if char == '"':
                pos += 1
                value = ''
                while pos < length and query[pos] != '"':
                    if query[pos] == '\\' and pos + 1 < length:
                        pos += 1
                        value += query[pos]
                    else:
                        value += query[pos]
                    pos += 1
                if pos >= length:
                    raise ValueError(f'Unterminated quote at position {start}')
                pos += 1  # skip closing quote
                tokens.append({'type': 'VALUE', 'value': value, 'pos': start})
                continue

            # Word (field name, value, or operator)
            if re.match(r'[a-zA-Z0-9_*.-]', char):
                value = ''
                while pos < length and re.match(r'[a-zA-Z0-9_*.-]', query[pos]):
                    value += query[pos]
                    pos += 1

                upper = value.upper()
                if upper in ('AND', 'OR', 'NOT'):
                    tokens.append({'type': 'OPERATOR', 'value': upper, 'pos': start})
                else:
                    # Look ahead to see if followed by : or comparison
                    lookahead = pos
                    while lookahead < length and query[lookahead].isspace():
                        lookahead += 1
                    if lookahead < length and query[lookahead] in (':', '<', '>'):
                        tokens.append({'type': 'FIELD', 'value': value, 'pos': start})
                    else:
                        tokens.append({'type': 'VALUE', 'value': value, 'pos': start})
                continue

            # Unknown character, skip
            pos += 1

        return tokens

    def _parse_kql_ast(self, tokens: list[dict]):
        """Parse tokens into an AST with operator precedence: NOT > AND > OR."""
        pos = 0

        def peek():
            return tokens[pos] if pos < len(tokens) else None

        def consume():
            nonlocal pos
            if pos >= len(tokens):
                return None
            token = tokens[pos]
            pos += 1
            return token

        def parse_expression():
            return parse_or()

        def parse_or():
            left = parse_and()
            while peek() and peek()['type'] == 'OPERATOR' and peek()['value'] == 'OR':
                consume()  # consume OR
                right = parse_and()
                left = {'type': 'OR', 'left': left, 'right': right}
            return left

        def parse_and():
            left = parse_not()
            while peek() and peek()['type'] == 'OPERATOR' and peek()['value'] == 'AND':
                consume()  # consume AND
                right = parse_not()
                left = {'type': 'AND', 'left': left, 'right': right}
            return left

        def parse_not():
            if peek() and peek()['type'] == 'OPERATOR' and peek()['value'] == 'NOT':
                consume()  # consume NOT
                operand = parse_not()
                return {'type': 'NOT', 'operand': operand}
            return parse_primary()

        def parse_primary():
            token = peek()
            if not token:
                raise ValueError('Unexpected end of input')

            # Parenthesized expression
            if token['type'] == 'LPAREN':
                consume()  # consume (
                expr = parse_expression()
                if not peek() or peek()['type'] != 'RPAREN':
                    raise ValueError('Missing closing parenthesis')
                consume()  # consume )
                return expr

            # Field query or range query
            if token['type'] == 'FIELD':
                field = consume()
                colon_or_comp = consume()

                if not colon_or_comp:
                    raise ValueError(f"Missing value after field at position {field['pos']}")

                # Range query (comparison operator directly after field)
                if colon_or_comp['type'] == 'COMPARISON':
                    value = consume()
                    if not value or value['type'] not in ('VALUE', 'FIELD'):
                        raise ValueError(f"Missing value after comparison at position {colon_or_comp['pos']}")
                    return {
                        'type': 'RANGE_QUERY',
                        'field': field['value'],
                        'value': value['value'],
                        'comparison': colon_or_comp['value']
                    }

                # Field query with colon, possibly followed by comparison (e.g., date:> 2024-01-01)
                if colon_or_comp['type'] == 'COLON':
                    next_token = peek()
                    # Check if next token is a comparison operator (range query with colon prefix)
                    if next_token and next_token['type'] == 'COMPARISON':
                        consume()  # consume comparison
                        value = consume()
                        if not value or value['type'] not in ('VALUE', 'FIELD'):
                            raise ValueError(f"Missing value after comparison at position {next_token['pos']}")
                        return {
                            'type': 'RANGE_QUERY',
                            'field': field['value'],
                            'value': value['value'],
                            'comparison': next_token['value']
                        }
                    # Regular field query (colon + value)
                    value = consume()
                    if not value or value['type'] not in ('VALUE', 'FIELD'):
                        raise ValueError(f"Missing value after field at position {colon_or_comp['pos']}")
                    return {
                        'type': 'FIELD_QUERY',
                        'field': field['value'],
                        'value': value['value'],
                        'operator': ':'
                    }

                raise ValueError(f"Expected : or comparison operator after field at position {field['pos']}")

            # Bare term (value without field)
            if token['type'] == 'VALUE':
                value = consume()
                return {'type': 'BARE_TERM', 'value': value['value']}

            raise ValueError(f"Unexpected token {token['type']} at position {token['pos']}")

        if not tokens:
            return None

        return parse_expression()

    def _ast_to_sql(self, ast):
        """Convert AST node to SQLAlchemy condition and Python filters.

        Returns:
            tuple: (sql_condition, python_filters)
            - sql_condition: SQLAlchemy condition or None
            - python_filters: list of (filter_type, filter_value) tuples
        """
        from sqlalchemy import and_, or_, not_
        from datetime import datetime as dt
        from ..utils.topic_policy import is_technical_event

        if ast is None:
            return None, []

        node_type = ast.get('type')

        if node_type == 'FIELD_QUERY':
            field = ast['field'].lower()
            value = ast['value']

            # Handle wildcard (*) - convert to SQL % for LIKE
            sql_value = value.replace('*', '%')

            if field == 'title':
                return Event.title.ilike(f'%{sql_value}%'), []
            elif field == 'description':
                return Event.description.ilike(f'%{sql_value}%'), []
            elif field == 'location':
                return Event.location.ilike(f'%{sql_value}%'), []
            elif field == 'tags':
                return Event.tags.any(Tag.name.ilike(f'%{sql_value}%')), []
            elif field == 'source':
                return Event.source.ilike(f'%{sql_value}%'), []
            elif field == 'free':
                # Check if event is free (keywords in title or description)
                free_keywords = ['ücretsiz', 'bedava', 'ücret yok', 'ücret alınmamaktadır', 'katılım ücretsiz']
                conditions = []
                for kw in free_keywords:
                    conditions.append(Event.title.ilike(f'%{kw}%'))
                    conditions.append(Event.description.ilike(f'%{kw}%'))
                is_free = or_(*conditions)
                if value.lower() == 'true':
                    return is_free, []
                elif value.lower() == 'false':
                    return not_(is_free), []
                return None, []
            elif field == 'tech':
                # Check if event is tech-related using topic policy
                # We need to evaluate this in Python, so we'll return a Python filter
                is_tech = True if value.lower() == 'true' else False
                return None, [('tech', is_tech)]

        elif node_type == 'RANGE_QUERY':
            field = ast['field'].lower()
            value = ast['value']
            comparison = ast['comparison']

            if field == 'date':
                try:
                    date_val = dt.fromisoformat(value)
                    if comparison == '>':
                        return Event.date > date_val, []
                    elif comparison == '<':
                        return Event.date < date_val, []
                    elif comparison == '>=':
                        return Event.date >= date_val, []
                    elif comparison == '<=':
                        return Event.date <= date_val, []
                except ValueError:
                    raise ValueError(f'Invalid date format: {value}')
            return None, []

        elif node_type == 'BARE_TERM':
            # Free text search across title, description, location
            value = ast['value']
            return or_(
                Event.title.ilike(f'%{value}%'),
                Event.description.ilike(f'%{value}%'),
                Event.location.ilike(f'%{value}%'),
            ), []

        elif node_type == 'AND':
            left_sql, left_filters = self._ast_to_sql(ast['left'])
            right_sql, right_filters = self._ast_to_sql(ast['right'])

            combined_sql = None
            if left_sql is not None and right_sql is not None:
                combined_sql = and_(left_sql, right_sql)
            elif left_sql is not None:
                combined_sql = left_sql
            elif right_sql is not None:
                combined_sql = right_sql

            return combined_sql, left_filters + right_filters

        elif node_type == 'OR':
            left_sql, left_filters = self._ast_to_sql(ast['left'])
            right_sql, right_filters = self._ast_to_sql(ast['right'])

            combined_sql = None
            if left_sql is not None and right_sql is not None:
                combined_sql = or_(left_sql, right_sql)
            elif left_sql is not None:
                combined_sql = left_sql
            elif right_sql is not None:
                combined_sql = right_sql

            return combined_sql, left_filters + right_filters

        elif node_type == 'NOT':
            operand_sql, operand_filters = self._ast_to_sql(ast['operand'])
            if operand_sql is not None:
                return not_(operand_sql), operand_filters
            return None, operand_filters

        return None, []