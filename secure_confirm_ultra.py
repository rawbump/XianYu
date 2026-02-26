"""
自动确认发货模块 - 安全修复版本
已移除exec()混淆代码，直接使用解密版本
"""
from secure_confirm_decrypted import SecureConfirm

__all__ = ['SecureConfirm']
