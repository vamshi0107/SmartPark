# Allows Django's MySQL backend to work via pure-Python PyMySQL (no C build tools needed on Windows)
try:
    import pymysql

    pymysql.install_as_MySQLdb()
except ImportError:
    pass
