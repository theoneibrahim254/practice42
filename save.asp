<%
Dim user_name,password
user_name = Request.Form("user_name")
password = Request.Form("password")

Dim conn, sql
set conn = Server.CreateObject("ADODB.Connection")
conn.Open "Provider=Microsoft.ACE.OLEDB.16.0;Data source=" & Server.MapPath("Database1.accdb")
sql = "INSERT INTO user_name([user_name], [password]) VALUES('" & user_name & "','" & password & "') conn.Execute sql"
conn.Close
set conn = Nothing

Response.Write "Data saved successfully!"
%>