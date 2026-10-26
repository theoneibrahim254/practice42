<%
Dim conn, rs, sql, dbPath, uname, pwd
uname = Request.Form("username")
pwd = Request.Form("password")

' Map the path to your database file
dbPath = Server.MapPath("database.accdb")

Set conn = Server.CreateObject("ADODB.Connection")
' Use ACE for .accdb or Jet for .mdb
conn.Open "Provider=Microsoft.ACE.OLEDB.12.0;Data Source=" & dbPath

' Basic query (Note: [password] is a reserved word in Access, so use brackets)
sql = "SELECT * FROM Users WHERE username='" & uname & "' AND [password]='" & pwd & "'"
Set rs = conn.Execute(sql)

If Not rs.EOF Then
    S


