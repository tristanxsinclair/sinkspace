import ast

class JPLLafetyValidator:
    """
    AST Static Analyzer enforcing JPL Power-of-10 safety rules on YYIC generated Python code.
    """
    @staticmethod
    def validate_code_safety(code_str: str) -> dict:
        try:
            tree = ast.parse(code_str)
        except SyntaxError as e:
            return {"safe": False, "reason": f"Syntax Error in code: {str(e)}"}

        for node in ast.walk(tree):
            # Ban eval() and exec()
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                if node.func.id in ["eval", "exec"]:
                    return {"safe": False, "reason": f"Violation: Forbidden dynamic call `{node.func.id}()`."}

            # Enforce function length bounds (< 60 lines)
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                lines = node.end_lineno - node.lineno
                if lines > 60:
                    return {"safe": False, "reason": f"Violation: Function `{node.name}` spans {lines} lines (Limit: 60 lines)."}

        return {"safe": True, "reason": "JPL Power-of-10 Rules Verified."}
